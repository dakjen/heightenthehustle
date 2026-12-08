"use server";

import { db } from "@/db";
import { resources, resourceClicks, resourceCategoryEnum, type Resource } from "@/db/schema";
import { asc, desc, eq, sql, gte, count, countDistinct } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { canAccessAdminArea, requireUser } from "@/lib/auth";
import { getSession } from "@/app/login/actions";
import { FormState } from "@/types/form-state";
import { notifyMembers, notifyHtml, esc, appUrl } from "@/lib/notify";

function text(formData: FormData, name: string): string {
  const v = formData.get(name);
  return typeof v === "string" ? v.trim() : "";
}

function checked(formData: FormData, name: string): boolean {
  const v = formData.get(name);
  return v === "on" || v === "true" || v === "1";
}

/** Auto-prepends https:// and validates. Returns null for empty, undefined for invalid. */
function normalizeUrl(raw: string): string | null | undefined {
  if (!raw) return null;
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const parsed = new URL(withScheme);
    if (!parsed.hostname.includes(".")) return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

function parseTags(raw: string): string[] {
  return Array.from(new Set(raw.split(",").map((t) => t.trim()).filter(Boolean)));
}

function revalidate() {
  revalidatePath("/dashboard/resources");
  revalidatePath("/dashboard/admin/resources");
}

const ORDER = [
  desc(resources.isFeatured),
  sql`${resources.deadline} asc nulls last`,
  asc(resources.title),
];

// ---------- Member ----------

export async function getPublishedResources(): Promise<Resource[]> {
  try {
    return await db.query.resources.findMany({
      where: eq(resources.isPublished, true),
      orderBy: ORDER,
    });
  } catch (error) {
    console.error("getPublishedResources failed (run `npm run db:apply`?):", error);
    return [];
  }
}

// ---------- Admin ----------

export async function getAllResources(): Promise<Resource[]> {
  const user = await requireUser();
  if (!canAccessAdminArea(user)) return [];
  try {
    return await db.query.resources.findMany({ orderBy: [desc(resources.updatedAt)] });
  } catch (error) {
    console.error("getAllResources failed (run `npm run db:apply`?):", error);
    return [];
  }
}

type ResourceInput = Omit<Resource, "id" | "createdById" | "createdAt" | "updatedAt" | "notifiedAt">;

function parseResourceForm(formData: FormData): { data?: ResourceInput; fieldErrors?: Record<string, string> } {
  const category = text(formData, "category") as Resource["category"];
  const title = text(formData, "title");
  const description = text(formData, "description");
  const urlRaw = text(formData, "url");
  const provider = text(formData, "provider");
  const deadline = text(formData, "deadline");
  const discountCode = text(formData, "discountCode");
  const amount = text(formData, "amount");
  const tags = parseTags(text(formData, "tags"));

  const fieldErrors: Record<string, string> = {};
  if (!resourceCategoryEnum.enumValues.includes(category)) fieldErrors.category = "Choose a category.";
  if (!title) fieldErrors.title = "Give the resource a title.";
  const url = normalizeUrl(urlRaw);
  if (url === undefined) fieldErrors.url = "Enter a valid link (e.g. example.com/apply).";
  if (deadline && Number.isNaN(Date.parse(deadline))) fieldErrors.deadline = "Enter a valid date.";
  if (Object.keys(fieldErrors).length) return { fieldErrors };

  return {
    data: {
      category,
      title,
      description: description || null,
      url: url ?? null,
      provider: provider || null,
      deadline: deadline ? new Date(`${deadline}T12:00:00`) : null,
      discountCode: discountCode || null,
      amount: amount || null,
      tags: tags.length ? tags : null,
      isPublished: checked(formData, "isPublished"),
      isFeatured: checked(formData, "isFeatured"),
    },
  };
}

/** Email every member about a newly published resource, once. */
async function announceIfNew(id: number): Promise<void> {
  const r = await db.query.resources.findFirst({ where: eq(resources.id, id) });
  if (!r || !r.isPublished || r.notifiedAt) return;
  const link = { href: `${appUrl()}/dashboard/resources`, label: "See it in the Resources Hub" };
  const lines = [
    r.provider ? `<strong>From:</strong> ${esc(r.provider)}` : "",
    r.amount ? `<strong>Amount:</strong> ${esc(r.amount)}` : "",
    r.deadline ? `<strong>Deadline:</strong> ${new Date(r.deadline).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}` : "",
    r.discountCode ? `<strong>Code:</strong> ${esc(r.discountCode)}` : "",
  ].filter(Boolean).join("<br/>");
  const html = notifyHtml(`New: ${esc(r.title)}`, `<p style="color:#910000;font-size:12px;letter-spacing:.2em;text-transform:uppercase;margin:0 0 8px">${esc(r.category)}</p>${r.description ? `<p>${esc(r.description)}</p>` : ""}${lines ? `<p>${lines}</p>` : ""}`, link);
  const text = `New in the HTH Resources Hub: ${r.title} (${r.category})\n\n${r.description ?? ""}\n${r.provider ? `From: ${r.provider}\n` : ""}${r.amount ? `Amount: ${r.amount}\n` : ""}${r.discountCode ? `Code: ${r.discountCode}\n` : ""}\n${link.href}`;
  await notifyMembers(`New resource: ${r.title}`, text, html, { href: "/dashboard/resources" });
  await db.update(resources).set({ notifiedAt: new Date() }).where(eq(resources.id, id));
}

export async function createResource(prevState: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  if (!canAccessAdminArea(user)) return { message: "", error: "Unauthorized." };

  const { data, fieldErrors } = parseResourceForm(formData);
  if (!data) return { message: "", error: "Please fix the highlighted fields.", fieldErrors };

  try {
    const [created] = await db.insert(resources).values({ ...data, createdById: user.id }).returning({ id: resources.id });
    await announceIfNew(created.id);
    revalidate();
    return { message: `"${data.title}" added.${data.isPublished ? " Members have been emailed." : ""}`, error: "" };
  } catch (error) {
    console.error("createResource failed:", error);
    return { message: "", error: "Something went wrong saving the resource. Please try again." };
  }
}

export async function updateResource(prevState: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  if (!canAccessAdminArea(user)) return { message: "", error: "Unauthorized." };

  const id = Number(text(formData, "id"));
  if (!Number.isInteger(id) || id <= 0) return { message: "", error: "Missing resource id." };

  const { data, fieldErrors } = parseResourceForm(formData);
  if (!data) return { message: "", error: "Please fix the highlighted fields.", fieldErrors };

  try {
    const updated = await db
      .update(resources)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(resources.id, id))
      .returning({ id: resources.id });
    if (!updated.length) return { message: "", error: "That resource no longer exists." };
    await announceIfNew(id);
    revalidate();
    return { message: `"${data.title}" saved.`, error: "" };
  } catch (error) {
    console.error("updateResource failed:", error);
    return { message: "", error: "Something went wrong saving the resource. Please try again." };
  }
}

export async function deleteResource(id: number): Promise<FormState> {
  const user = await requireUser();
  if (!canAccessAdminArea(user)) return { message: "", error: "Unauthorized." };
  if (!Number.isInteger(id) || id <= 0) return { message: "", error: "Missing resource id." };
  try {
    await db.delete(resources).where(eq(resources.id, id));
    revalidate();
    return { message: "Deleted.", error: "" };
  } catch (error) {
    console.error("deleteResource failed:", error);
    return { message: "", error: "Failed to delete." };
  }
}

export async function toggleResource(id: number, patch: { isPublished?: boolean; isFeatured?: boolean }): Promise<FormState> {
  const user = await requireUser();
  if (!canAccessAdminArea(user)) return { message: "", error: "Unauthorized." };
  if (!Number.isInteger(id) || id <= 0) return { message: "", error: "Missing resource id." };
  const set: { isPublished?: boolean; isFeatured?: boolean } = {};
  if (typeof patch.isPublished === "boolean") set.isPublished = patch.isPublished;
  if (typeof patch.isFeatured === "boolean") set.isFeatured = patch.isFeatured;
  if (!Object.keys(set).length) return { message: "", error: "Nothing to change." };
  try {
    await db.update(resources).set({ ...set, updatedAt: new Date() }).where(eq(resources.id, id));
    if (set.isPublished) await announceIfNew(id);
    revalidate();
    return { message: "Saved.", error: "" };
  } catch (error) {
    console.error("toggleResource failed:", error);
    return { message: "", error: "Failed to save." };
  }
}

// ---------- Usage tracking ----------

/** Logs an Open click or code copy for the signed-in member. Never throws. */
export async function trackResourceClick(resourceId: number, action: "open" | "copy_code" = "open"): Promise<void> {
  try {
    const session = await getSession();
    await db.insert(resourceClicks).values({ resourceId, userId: session?.user?.id ?? null, action });
  } catch (error) {
    console.warn("trackResourceClick failed:", error);
  }
}

export type ResourceStats = { resourceId: number; clicks: number; copies: number; uniqueUsers: number; last30: number };

/** Per-resource usage for the admin view. */
export async function getResourceStats(): Promise<Record<number, ResourceStats>> {
  const user = await requireUser();
  if (!canAccessAdminArea(user)) return {};
  try {
    const since = new Date(Date.now() - 30 * 86_400_000);
    const rows = await db
      .select({
        resourceId: resourceClicks.resourceId,
        clicks: count(sql`case when ${resourceClicks.action} = 'open' then 1 end`),
        copies: count(sql`case when ${resourceClicks.action} = 'copy_code' then 1 end`),
        uniqueUsers: countDistinct(resourceClicks.userId),
        last30: count(sql`case when ${resourceClicks.clickedAt} >= ${since} then 1 end`),
      })
      .from(resourceClicks)
      .groupBy(resourceClicks.resourceId);
    void gte;
    return Object.fromEntries(rows.map((r) => [r.resourceId, { resourceId: r.resourceId, clicks: Number(r.clicks), copies: Number(r.copies), uniqueUsers: Number(r.uniqueUsers), last30: Number(r.last30) }]));
  } catch (error) {
    console.error("getResourceStats failed (run `npm run db:apply`?):", error);
    return {};
  }
}
