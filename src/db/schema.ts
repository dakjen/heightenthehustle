import { pgTable, serial, text, varchar, pgEnum, boolean, integer, numeric, timestamp, uniqueIndex, index, jsonb, AnyPgColumn } from 'drizzle-orm/pg-core';
import { relations, InferSelectModel } from 'drizzle-orm';

// --- Enums ---
export const userRole = pgEnum('user_role', ['admin', 'internal', 'external']);
export const userStatus = pgEnum('user_status', ['pending', 'approved', 'rejected']);
export const businessTypeEnum = pgEnum('business_type', ['Sole Proprietorship', 'Partnership', 'Limited Liability Company (LLC)', 'Corporation']);
export const businessTaxStatusEnum = pgEnum('business_tax_status', ['S-Corporation', 'C-Corporation', 'Not Applicable']);
export const demographicCategoryEnum = pgEnum('demographic_category', ['Race', 'Gender', 'Religion']);
export const locationCategoryEnum = pgEnum('location_category', ['City', 'Region', 'State']);
export const classTypeEnum = pgEnum('class_type', ['pre-course', 'hth-course']);
export const enrollmentStatusEnum = pgEnum('enrollment_status', ['enrolled', 'completed', 'dropped', 'pending', 'rejected']);
export const businessStageEnum = pgEnum('business_stage', ['Idea', 'Startup', 'Growing', 'Established']);
export const intakeStatusEnum = pgEnum('intake_status', ['submitted', 'reviewed', 'archived']);
export const cohortStatusEnum = pgEnum('cohort_status', ['upcoming', 'open', 'in_progress', 'completed']);
export const supportCategoryEnum = pgEnum('support_category', ['Emergency / Urgent Issue', 'Cash Flow, Payroll or Debt', 'Line of Credit / Loans', 'Grants & Funding', 'Legal', 'Contracts & Procurement', 'Accounting & Taxes', 'Licensing & Permits', 'Landlord, Lease or Property', 'Customer or Vendor Dispute', 'Operations & Staffing', 'Marketing & Branding', 'Other']);
export const supportUrgencyEnum = pgEnum('support_urgency', ['low', 'normal', 'high']);
export const supportStatusEnum = pgEnum('support_status', ['open', 'in_progress', 'resolved', 'closed']);
export const resourceCategoryEnum = pgEnum('resource_category', ['Grants & Opportunities', 'Business Resources', 'Deals & Discounts']);
export const submissionStatusEnum = pgEnum('submission_status', ['submitted', 'graded', 'returned']);
export const documentKindEnum = pgEnum('document_kind', ['W-9', 'Pitch Deck', 'Business Plan', 'Financials', 'ID / Verification', 'Certification', 'Other']);
export const documentStatusEnum = pgEnum('document_status', ['received', 'verified', 'rejected']);
export const documentActionEnum = pgEnum('document_action', ['upload', 'view', 'download', 'verify', 'reject', 'delete', 'denied']);

// --- Tables ---
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  phone: varchar('phone', { length: 20 }).notNull(),
  email: text('email').notNull().unique(),
  password: varchar('password', { length: 256 }).notNull(),
  role: userRole('role').notNull().default('external'),
  status: userStatus('status').notNull().default('pending'),
  hasBusinessProfile: boolean('has_business_profile').notNull().default(false),
  personalAddress: text('personal_address'),
  personalCity: text('personal_city'),
  personalState: varchar('personal_state', { length: 2 }),
  personalZipCode: varchar('personal_zip_code', { length: 10 }),
  profilePhotoUrl: text('profile_photo_url'),
  businessName: text('business_name'), // Optional business name for account requests
  pitchEventIds: integer('pitch_event_ids').array(), // Pitch competitions they took part in (asked at account request)
  pitchEventOther: text('pitch_event_other'), // Free text when their competition isn't in the list
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  isCisgender: boolean('is_cisgender').notNull().default(false),
  isTransgender: boolean('is_transgender').notNull().default(false),
  isOptedOut: boolean('is_opted_out').notNull().default(false),
  canApproveRequests: boolean('can_approve_requests').notNull().default(false), // New permission for approving requests
  canMessageAdmins: boolean('can_message_admins').notNull().default(false), // New permission for messaging admins
  canManageClasses: boolean('can_manage_classes').notNull().default(false), // New permission for managing classes
  canManageBusinesses: boolean('can_manage_businesses').notNull().default(false), // New permission for managing businesses
  // Add-on for staff: open W-9s, IDs and financials. Grants no admin area on its own (see src/lib/documents.ts).
  canViewSensitiveDocuments: boolean('can_view_sensitive_documents').notNull().default(false),
});

export const demographics = pgTable('demographics', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  category: demographicCategoryEnum('category').notNull(),
});

export const locations = pgTable('locations', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  category: locationCategoryEnum('category').notNull().default('City'),
});

export const businesses = pgTable('businesses', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id),
  businessName: text('business_name').notNull(),
  ownerName: text('owner_name').notNull(),
  percentOwnership: numeric('percent_ownership').notNull(),
  businessType: businessTypeEnum('business_type').notNull(),
  businessTaxStatus: businessTaxStatusEnum('business_tax_status').notNull(),
  businessDescription: text('business_description'),
  businessIndustry: text('business_industry').notNull(),
  naicsCode: varchar('naics_code', { length: 6 }),
  logoUrl: text('logo_url'),
  businessProfilePhotoUrl: text('business_profile_photo_url'),
  businessMaterialsUrl: text('business_materials_url'),
  streetAddress: text('street_address'),
  city: text('city'),
  state: varchar('state', { length: 2 }),
  zipCode: varchar('zip_code', { length: 10 }),
  phone: varchar('phone', { length: 20 }),
  website: text('website'),
  isArchived: boolean('is_archived').notNull().default(false),
  locationId: integer('location_id').references(() => locations.id), // Keep for backward compatibility or if still used for a primary location
  stateLocationId: integer('state_location_id').references(() => locations.id),
  regionLocationId: integer('region_location_id').references(() => locations.id),
  demographicIds: integer('demographic_ids').array(),
  material1Url: text('material1_url'),
  material1Title: text('material1_title'),
  material2Url: text('material2_url'),
  material2Title: text('material2_title'),
  material3Url: text('material3_url'),
  material3Title: text('material3_title'),
  material4Url: text('material4_url'),
  material4Title: text('material4_title'),
  material5Url: text('material5_url'),
  material5Title: text('material5_title'),
});

export const massMessages = pgTable('mass_messages', {
  id: serial('id').primaryKey(),
  adminId: integer('admin_id').notNull().references(() => users.id),
  content: text('content').notNull(),
  targetLocationIds: integer('target_location_ids').array(),
  targetDemographicIds: integer('target_demographic_ids').array(),
  timestamp: timestamp('timestamp', { withTimezone: true }).notNull().defaultNow(),
});

export const individualMessages = pgTable('individual_messages', {
  id: serial('id').primaryKey(),
  senderId: integer('sender_id').notNull().references(() => users.id),
  recipientId: integer('recipient_id').notNull().references(() => users.id),
  content: text('content').notNull(),
  timestamp: timestamp('timestamp', { withTimezone: true }).notNull().defaultNow(),
  read: boolean('read').notNull().default(false),
  replyToMessageId: integer('reply_to_message_id').references((): AnyPgColumn => individualMessages.id),
});



export const pitchCompetitionEvents = pgTable('pitch_competition_events', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description'),
  startDate: timestamp('start_date', { withTimezone: true }),
  endDate: timestamp('end_date', { withTimezone: true }),
  createdById: integer('created_by_id').notNull().references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const pitchSubmissions = pgTable('pitch_submissions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id),
  competitionEventId: integer('competition_event_id').notNull().references(() => pitchCompetitionEvents.id),
  projectName: text('project_name').notNull(),
  projectLocation: text('project_location').notNull(),
  pitchVideoUrl: text('pitch_video_url'),
  pitchDeckUrl: text('pitch_deck_url'),
  submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow(),
});

export const classes = pgTable('classes', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description'),
  teacherId: integer('teacher_id').notNull().references(() => users.id),
  type: classTypeEnum('type').notNull().default('hth-course'),
  syllabusUrl: text('syllabus_url'),
  isPublished: boolean('is_published').notNull().default(false), // hidden from members until published
  coverImageUrl: text('cover_image_url'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const lessons = pgTable('lessons', {
  id: serial('id').primaryKey(),
  classId: integer('class_id').notNull().references(() => classes.id),
  title: text('title').notNull(),
  unit: text('unit'), // optional unit name: lessons sharing one are grouped under it in the outline
  summary: text('summary'), // one or two lines shown in the lesson list
  content: text('content'), // Markdown
  videoUrl: text('video_url'), // YouTube/Vimeo/Loom link embedded at the top of the lesson
  durationMinutes: integer('duration_minutes'),
  isPublished: boolean('is_published').notNull().default(true),
  order: integer('order').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const enrollments = pgTable('enrollments', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id),
  classId: integer('class_id').notNull().references(() => classes.id),
  cohortId: integer('cohort_id').references(() => cohorts.id), // which cohort run they're in
  status: enrollmentStatusEnum('status').notNull().default('pending'),
  enrollmentDate: timestamp('enrollment_date', { withTimezone: true }).notNull().defaultNow(),
});

// Files attached to a course (lessonId null) or a specific lesson: templates, worksheets, slides.
export const courseAttachments = pgTable('course_attachments', {
  id: serial('id').primaryKey(),
  classId: integer('class_id').notNull().references(() => classes.id, { onDelete: 'cascade' }),
  lessonId: integer('lesson_id').references(() => lessons.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  fileName: text('file_name').notNull(),
  url: text('url').notNull(),
  contentType: text('content_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  uploadedById: integer('uploaded_by_id').notNull().references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// Homework. Attached to a lesson (or the course when lessonId is null).
export const assignments = pgTable('assignments', {
  id: serial('id').primaryKey(),
  classId: integer('class_id').notNull().references(() => classes.id, { onDelete: 'cascade' }),
  lessonId: integer('lesson_id').references(() => lessons.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  instructions: text('instructions'), // Markdown
  dueDate: timestamp('due_date', { withTimezone: true }),
  allowsText: boolean('allows_text').notNull().default(true),
  allowsFile: boolean('allows_file').notNull().default(true),
  points: integer('points'), // null = pass/fail or ungraded
  isPublished: boolean('is_published').notNull().default(true),
  order: integer('order').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const assignmentSubmissions = pgTable('assignment_submissions', {
  id: serial('id').primaryKey(),
  assignmentId: integer('assignment_id').notNull().references(() => assignments.id, { onDelete: 'cascade' }),
  userId: integer('user_id').notNull().references(() => users.id),
  cohortId: integer('cohort_id').references(() => cohorts.id),
  text: text('text'),
  fileName: text('file_name'),
  fileBlobPathname: text('file_blob_pathname'), // private blob; served via /api/submissions/[id]/file
  fileContentType: text('file_content_type'),
  fileSizeBytes: integer('file_size_bytes'),
  status: submissionStatusEnum('status').notNull().default('submitted'),
  score: integer('score'),
  feedback: text('feedback'),
  gradedById: integer('graded_by_id').references(() => users.id),
  gradedAt: timestamp('graded_at', { withTimezone: true }),
  submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('assignment_submissions_assignment_user_idx').on(t.assignmentId, t.userId)]);

// Which lessons a member has completed.
export const lessonProgress = pgTable('lesson_progress', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id),
  lessonId: integer('lesson_id').notNull().references(() => lessons.id, { onDelete: 'cascade' }),
  completedAt: timestamp('completed_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('lesson_progress_user_lesson_idx').on(t.userId, t.lessonId)]);

export const businessToCompetition = pgTable('business_to_competition', {
  id: serial('id').primaryKey(),
  businessId: integer('business_id').notNull().references(() => businesses.id),
  competitionEventId: integer('competition_event_id').notNull().references(() => pitchCompetitionEvents.id),
  status: text('status').default('assigned'), // e.g., 'assigned', 'participating', 'winner'
});

// Who was chosen at a pitch competition, and their place. A winner may not have a portal account.
export const pitchWinners = pgTable('pitch_winners', {
  id: serial('id').primaryKey(),
  competitionEventId: integer('competition_event_id').notNull().references(() => pitchCompetitionEvents.id, { onDelete: 'cascade' }),
  place: integer('place').notNull(), // 1 = first place
  businessName: text('business_name').notNull(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('pitch_winners_event_place_idx').on(t.competitionEventId, t.place)]);

// --- Partners and referrals ---
/** An outside business HTH sends members to. Shown on the Resources page when published. */
export const partners = pgTable('partners', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  specialty: text('specialty'), // short label, e.g. "Bookkeeping" or "Small business law"
  description: text('description'),
  url: text('url'),
  contactName: text('contact_name'),
  contactEmail: text('contact_email'), // where "you have a referral" emails go
  contactUserId: integer('contact_user_id').references(() => users.id, { onDelete: 'set null' }), // their portal login, if they have one
  acceptsReferrals: boolean('accepts_referrals').notNull().default(true), // false = link only
  isPublished: boolean('is_published').notNull().default(false),
  position: integer('position').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** A member asking to be referred to a partner. The team sends it on; only then can the partner see it. */
export const partnerReferrals = pgTable('partner_referrals', {
  id: serial('id').primaryKey(),
  partnerId: integer('partner_id').notNull().references(() => partners.id, { onDelete: 'cascade' }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  businessId: integer('business_id').references(() => businesses.id, { onDelete: 'set null' }),
  businessName: text('business_name').notNull(),
  message: text('message'), // what the member needs
  status: text('status').notNull().default('requested'), // requested | sent | contacted | closed | declined
  teamNote: text('team_note'), // staff only
  partnerNote: text('partner_note'), // written by the partner, seen by staff
  sentAt: timestamp('sent_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// --- Lesson quizzes and certificates ---
export type QuizQuestion = { q: string; options: string[]; answer: number; why: string };

/** A short multiple-choice quiz for one lesson. Kept beside the lesson so lesson queries never carry the answers. */
export const lessonQuizzes = pgTable('lesson_quizzes', {
  lessonId: integer('lesson_id').primaryKey().references(() => lessons.id, { onDelete: 'cascade' }),
  questions: jsonb('questions').$type<QuizQuestion[]>().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** A member's latest result on a lesson quiz. Once passed, it stays passed. */
export const quizResults = pgTable('quiz_results', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  lessonId: integer('lesson_id').notNull().references(() => lessons.id, { onDelete: 'cascade' }),
  score: integer('score').notNull(),
  total: integer('total').notNull(),
  passed: boolean('passed').notNull(),
  attempts: integer('attempts').notNull().default(1),
  takenAt: timestamp('taken_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('quiz_results_user_lesson_idx').on(t.userId, t.lessonId)]);

/** Issued once when a member finishes every lesson in a course. The name and title are kept as they were on that day. */
export const certificates = pgTable('certificates', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  classId: integer('class_id').notNull().references(() => classes.id, { onDelete: 'cascade' }),
  code: text('code').notNull().unique(),
  recipientName: text('recipient_name').notNull(),
  courseTitle: text('course_title').notNull(),
  lessonCount: integer('lesson_count').notNull(),
  issuedAt: timestamp('issued_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('certificates_user_class_idx').on(t.userId, t.classId)]);

// --- Pitch competition command center ---
/** Per-competition settings. Kept beside the event so older queries on the event table are unaffected. */
export const pitchEventSettings = pgTable('pitch_event_settings', {
  competitionEventId: integer('competition_event_id').primaryKey().references(() => pitchCompetitionEvents.id, { onDelete: 'cascade' }),
  location: text('location'),
  eventTime: text('event_time'), // free text, e.g. "10:00 AM to 2:00 PM"
  isPublished: boolean('is_published').notNull().default(false), // members can see it
  applicationsOpenAt: timestamp('applications_open_at', { withTimezone: true }),
  applicationsCloseAt: timestamp('applications_close_at', { withTimezone: true }),
  applicationIntro: text('application_intro'), // shown at the top of the application form
  schedule: text('schedule'), // day-of schedule, emailed to the people chosen to pitch
  deckDueAt: timestamp('deck_due_at', { withTimezone: true }), // final pitch deck deadline
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** One question on a competition's application form. */
export const pitchQuestions = pgTable('pitch_questions', {
  id: serial('id').primaryKey(),
  competitionEventId: integer('competition_event_id').notNull().references(() => pitchCompetitionEvents.id, { onDelete: 'cascade' }),
  position: integer('position').notNull().default(0),
  label: text('label').notNull(),
  help: text('help'),
  type: text('type').notNull().default('short'), // short | long | number | money | choice | yesno | file
  options: text('options').array(), // for "choice"
  required: boolean('required').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** A member's application to one competition. One per member per competition. */
export const pitchApplications = pgTable('pitch_applications', {
  id: serial('id').primaryKey(),
  competitionEventId: integer('competition_event_id').notNull().references(() => pitchCompetitionEvents.id, { onDelete: 'cascade' }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  businessId: integer('business_id').references(() => businesses.id, { onDelete: 'set null' }),
  businessName: text('business_name').notNull(),
  status: text('status').notNull().default('submitted'), // submitted | accepted | waitlisted | declined
  answers: jsonb('answers').$type<Record<string, string>>().notNull().default({}), // question id -> answer
  submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  reviewedById: integer('reviewed_by_id').references(() => users.id, { onDelete: 'set null' }),
  teamNotes: text('team_notes'), // staff only, never shown to the member
  chosenNotifiedAt: timestamp('chosen_notified_at', { withTimezone: true }), // "you've been chosen" email sent
  scheduleSentAt: timestamp('schedule_sent_at', { withTimezone: true }),
  // Final pitch deck: one private file, locked once submitted.
  deckFileName: text('deck_file_name'),
  deckContentType: text('deck_content_type'),
  deckSizeBytes: integer('deck_size_bytes'),
  deckBlobPathname: text('deck_blob_pathname'),
  deckSubmittedAt: timestamp('deck_submitted_at', { withTimezone: true }),
}, (t) => [uniqueIndex('pitch_applications_event_user_idx').on(t.competitionEventId, t.userId)]);

/** Files attached to an application. Stored privately; downloaded through /api/pitch/files/[id]. */
export const pitchApplicationFiles = pgTable('pitch_application_files', {
  id: serial('id').primaryKey(),
  applicationId: integer('application_id').notNull().references(() => pitchApplications.id, { onDelete: 'cascade' }),
  questionId: integer('question_id').references(() => pitchQuestions.id, { onDelete: 'set null' }),
  label: text('label').notNull(),
  fileName: text('file_name').notNull(),
  contentType: text('content_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  blobPathname: text('blob_pathname').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Photos members upload from a competition. */
export const pitchPhotos = pgTable('pitch_photos', {
  id: serial('id').primaryKey(),
  competitionEventId: integer('competition_event_id').notNull().references(() => pitchCompetitionEvents.id, { onDelete: 'cascade' }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  url: text('url').notNull(),
  fileName: text('file_name').notNull(),
  caption: text('caption'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Budget for a competition: sponsorships (money in) and expenses (money out). Team only. */
export const pitchBudgetItems = pgTable('pitch_budget_items', {
  id: serial('id').primaryKey(),
  competitionEventId: integer('competition_event_id').notNull().references(() => pitchCompetitionEvents.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(), // sponsorship | expense | prize | document (a link to a file or folder, e.g. in Box; no amount)
  name: text('name').notNull(), // the sponsor, or what the money is for
  amountCents: integer('amount_cents').notNull().default(0),
  isSettled: boolean('is_settled').notNull().default(false), // sponsorship: money received. expense: paid. prize: given out.
  linkUrl: text('link_url'), // contract, invoice, receipt, sponsor page
  notes: text('notes'),
  createdById: integer('created_by_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('pitch_budget_items_event_idx').on(t.competitionEventId)]);
export type PitchBudgetItem = typeof pitchBudgetItems.$inferSelect;

// --- HTH curriculum cohorts + waitlist ---
export const cohorts = pgTable('cohorts', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(), // e.g. "January 2027 Cohort"
  description: text('description'),
  startDate: timestamp('start_date', { withTimezone: true }),
  endDate: timestamp('end_date', { withTimezone: true }),
  status: cohortStatusEnum('status').notNull().default('upcoming'),
  isWaitlistOpen: boolean('is_waitlist_open').notNull().default(true),
  createdById: integer('created_by_id').notNull().references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const cohortWaitlist = pgTable('cohort_waitlist', {
  id: serial('id').primaryKey(),
  cohortId: integer('cohort_id').notNull().references(() => cohorts.id, { onDelete: 'cascade' }),
  userId: integer('user_id').references(() => users.id), // set when a signed-in member joins
  name: text('name').notNull(),
  email: text('email').notNull(),
  phone: varchar('phone', { length: 20 }),
  businessName: text('business_name'),
  notes: text('notes'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('cohort_waitlist_cohort_email_idx').on(t.cohortId, t.email)]);

// --- Specialized support requests (tickets) ---
export const supportRequests = pgTable('support_requests', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id),
  businessId: integer('business_id').references(() => businesses.id),
  category: supportCategoryEnum('category').notNull(),
  subject: text('subject').notNull(),
  details: text('details').notNull(),
  amountNeeded: text('amount_needed'), // free text, e.g. "$50,000"
  neededBy: timestamp('needed_by', { withTimezone: true }),
  urgency: supportUrgencyEnum('urgency').notNull().default('normal'),
  status: supportStatusEnum('status').notNull().default('open'),
  adminNotes: text('admin_notes'),
  assignedToId: integer('assigned_to_id').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// --- Resources hub (grants, business resources, provider deals) ---
export const resources = pgTable('resources', {
  id: serial('id').primaryKey(),
  category: resourceCategoryEnum('category').notNull(),
  title: text('title').notNull(),
  description: text('description'),
  url: text('url'), // external link (application page, provider site, etc.)
  provider: text('provider'), // who offers it, e.g. "SBA", "QuickBooks"
  deadline: timestamp('deadline', { withTimezone: true }), // grants/opportunities
  discountCode: text('discount_code'), // deals
  amount: text('amount'), // e.g. "$5,000 – $25,000" or "30% off"
  tags: text('tags').array(),
  isPublished: boolean('is_published').notNull().default(true),
  isFeatured: boolean('is_featured').notNull().default(false),
  notifiedAt: timestamp('notified_at', { withTimezone: true }), // when members were emailed about it
  createdById: integer('created_by_id').notNull().references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// Resource usage: one row per Open click or code copy.
export const resourceClicks = pgTable('resource_clicks', {
  id: serial('id').primaryKey(),
  resourceId: integer('resource_id').notNull().references(() => resources.id, { onDelete: 'cascade' }),
  userId: integer('user_id').references(() => users.id),
  action: text('action').notNull().default('open'), // 'open' | 'copy_code'
  clickedAt: timestamp('clicked_at', { withTimezone: true }).notNull().defaultNow(),
});

// --- Secure documents (private blob storage; served only through an authenticated route) ---
// Who may open which kind is decided in src/lib/documents.ts.
export const documents = pgTable('documents', {
  id: serial('id').primaryKey(),
  // No cascade on purpose: deleting a member goes through deleteUserAndDocuments(), which also removes the files.
  ownerId: integer('owner_id').notNull().references(() => users.id),
  businessId: integer('business_id').references(() => businesses.id, { onDelete: 'set null' }), // a deleted business only untags the file
  kind: documentKindEnum('kind').notNull(),
  title: text('title').notNull(),
  fileName: text('file_name').notNull(),
  contentType: text('content_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  blobPathname: text('blob_pathname').notNull(), // private blob key; never exposed to the client
  notes: text('notes'),
  uploadedById: integer('uploaded_by_id').references(() => users.id, { onDelete: 'set null' }), // member or admin on their behalf
  status: documentStatusEnum('status').notNull().default('received'),
  reviewedById: integer('reviewed_by_id').references(() => users.id, { onDelete: 'set null' }),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  reviewNote: text('review_note'), // shown to the member, e.g. why a W-9 was rejected
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('documents_blob_pathname_idx').on(t.blobPathname), // one row per stored file
  index('documents_owner_idx').on(t.ownerId),
  index('documents_kind_idx').on(t.kind),
]);

/**
 * Every upload, view, download, review and delete of a document, and every
 * refused attempt to open one. No foreign keys on purpose: the trail has to
 * outlive the document, its owner and the person who opened it, so names are
 * copied in at the time.
 */
export const documentAccessLog = pgTable('document_access_log', {
  id: serial('id').primaryKey(),
  documentId: integer('document_id').notNull(),
  ownerId: integer('owner_id').notNull(),
  kind: documentKindEnum('kind').notNull(),
  action: documentActionEnum('action').notNull(),
  actorId: integer('actor_id').notNull(),
  actorName: text('actor_name').notNull(),
  ip: text('ip'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('document_access_log_document_idx').on(t.documentId),
  index('document_access_log_owner_idx').on(t.ownerId),
  index('document_access_log_created_idx').on(t.createdAt),
  index('document_access_log_actor_created_idx').on(t.actorId, t.createdAt),
]);

// --- Password resets ---
/**
 * One row per "forgot my password" request.
 *
 * Only the SHA-256 of the token is stored, so a leaked database row cannot be
 * turned back into a working reset link. A row is single-use (`usedAt`) and
 * short-lived (`expiresAt`); see src/lib/password-reset.ts.
 */
export const passwordResetTokens = pgTable('password_reset_tokens', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(), // sha256 hex of the token in the emailed link
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }), // set the moment the token is redeemed
  requestedIp: text('requested_ip'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const clientIntakeForms = pgTable('client_intake_forms', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id),
  businessStage: businessStageEnum('business_stage').notNull(),
  businessDescription: text('business_description').notNull(),
  servicesNeeded: text('services_needed').array(),
  currentRevenue: varchar('current_revenue', { length: 50 }),
  numberOfEmployees: varchar('number_of_employees', { length: 50 }),
  primaryGoals: text('primary_goals').notNull(),
  biggestChallenges: text('biggest_challenges').notNull(),
  howDidYouHear: text('how_did_you_hear'),
  // Pitch competition events the client says they pitched at (multi-select, optional)
  pitchEventIds: integer('pitch_event_ids').array(),
  additionalNotes: text('additional_notes'),
  status: intakeStatusEnum('status').notNull().default('submitted'),
  submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow(),
});

// --- Types for InferSelectModel ---
export type Demographic = InferSelectModel<typeof demographics>;
export type Location = InferSelectModel<typeof locations>;
export type User = InferSelectModel<typeof users>;
export type Business = InferSelectModel<typeof businesses>;
export type BusinessWithDemographic = InferSelectModel<typeof businesses> & { demographic: Demographic | null };
export type BusinessWithLocation = InferSelectModel<typeof businesses> & { location: Location | null, stateLocation: Location | null, regionLocation: Location | null };
export type BusinessWithDemographicAndLocation = InferSelectModel<typeof businesses> & { demographic: Demographic | null, location: Location | null };
export type MassMessage = InferSelectModel<typeof massMessages>;
export type IndividualMessage = InferSelectModel<typeof individualMessages>;
export type PitchCompetitionEvent = InferSelectModel<typeof pitchCompetitionEvents>;
export type PitchSubmission = InferSelectModel<typeof pitchSubmissions>;
export type BusinessToCompetition = InferSelectModel<typeof businessToCompetition>;
export type ClientIntakeForm = InferSelectModel<typeof clientIntakeForms>;
export type Cohort = InferSelectModel<typeof cohorts>;
export type Lesson = InferSelectModel<typeof lessons>;
export type Class = InferSelectModel<typeof classes>;
export type Enrollment = InferSelectModel<typeof enrollments>;
export type LessonProgress = InferSelectModel<typeof lessonProgress>;
export type CourseAttachment = InferSelectModel<typeof courseAttachments>;
export type Assignment = InferSelectModel<typeof assignments>;
export type AssignmentSubmission = InferSelectModel<typeof assignmentSubmissions>;
export type SupportRequest = InferSelectModel<typeof supportRequests>;
export type Resource = InferSelectModel<typeof resources>;
export type ResourceClick = InferSelectModel<typeof resourceClicks>;
export type SecureDocument = InferSelectModel<typeof documents>;
export type DocumentAccessLogEntry = InferSelectModel<typeof documentAccessLog>;
export type CohortWaitlistEntry = InferSelectModel<typeof cohortWaitlist>;
export type PasswordResetToken = InferSelectModel<typeof passwordResetTokens>;


// --- Relations ---
export const usersRelations = relations(users, ({ many }) => ({
  businesses: many(businesses),
  sentMessages: many(individualMessages, { relationName: 'sent_messages' }),
  receivedMessages: many(individualMessages, { relationName: 'received_messages' }),
  enrollments: many(enrollments),
  createdPitchCompetitionEvents: many(pitchCompetitionEvents),
  pitchSubmissions: many(pitchSubmissions),
  intakeForms: many(clientIntakeForms),
}));

export const businessesRelations = relations(businesses, ({ one, many }) => ({
  user: one(users, {
    fields: [businesses.userId],
    references: [users.id],
  }),
  location: one(locations, {
    fields: [businesses.locationId],
    references: [locations.id],
  }),
  stateLocation: one(locations, {
    fields: [businesses.stateLocationId],
    references: [locations.id],
  }),
  regionLocation: one(locations, {
    fields: [businesses.regionLocationId],
    references: [locations.id],
  }),
  businessToCompetitions: many(businessToCompetition),
}));

export const massMessagesRelations = relations(massMessages, ({ one }) => ({
  admin: one(users, {
    fields: [massMessages.adminId],
    references: [users.id],
  }),
}));

export const individualMessagesRelations = relations(individualMessages, ({ one }) => ({
  sender: one(users, {
    fields: [individualMessages.senderId],
    references: [users.id],
    relationName: 'sent_messages',
  }),
  recipient: one(users, {
    fields: [individualMessages.recipientId],
    references: [users.id],
    relationName: 'received_messages',
  }),
  replyToMessage: one(individualMessages, {
    fields: [individualMessages.replyToMessageId],
    references: [individualMessages.id],
  }),
}));



export const pitchCompetitionEventsRelations = relations(pitchCompetitionEvents, ({ one, many }) => ({
  createdBy: one(users, {
    fields: [pitchCompetitionEvents.createdById],
    references: [users.id],
  }),
  submissions: many(pitchSubmissions),
  businessToCompetitions: many(businessToCompetition),
}));

export const pitchSubmissionsRelations = relations(pitchSubmissions, ({ one }) => ({
  user: one(users, {
    fields: [pitchSubmissions.userId],
    references: [users.id],
  }),
  competitionEvent: one(pitchCompetitionEvents, {
    fields: [pitchSubmissions.competitionEventId],
    references: [pitchCompetitionEvents.id],
  }),
}));

export const classesRelations = relations(classes, ({ one, many }) => ({
  teacher: one(users, {
    fields: [classes.teacherId],
    references: [users.id],
  }),
  lessons: many(lessons),
  enrollments: many(enrollments),
}));

export const lessonsRelations = relations(lessons, ({ one }) => ({
  class: one(classes, {
    fields: [lessons.classId],
    references: [classes.id],
  }),
}));

export const enrollmentsRelations = relations(enrollments, ({ one }) => ({
  user: one(users, {
    fields: [enrollments.userId],
    references: [users.id],
  }),
  class: one(classes, {
    fields: [enrollments.classId],
    references: [classes.id],
  }),
  cohort: one(cohorts, {
    fields: [enrollments.cohortId],
    references: [cohorts.id],
  }),
}));

export const partnersRelations = relations(partners, ({ one, many }) => ({
  contactUser: one(users, { fields: [partners.contactUserId], references: [users.id] }),
  referrals: many(partnerReferrals),
}));

export const partnerReferralsRelations = relations(partnerReferrals, ({ one }) => ({
  partner: one(partners, { fields: [partnerReferrals.partnerId], references: [partners.id] }),
  user: one(users, { fields: [partnerReferrals.userId], references: [users.id] }),
  business: one(businesses, { fields: [partnerReferrals.businessId], references: [businesses.id] }),
}));

export const pitchApplicationsRelations = relations(pitchApplications, ({ one, many }) => ({
  user: one(users, { fields: [pitchApplications.userId], references: [users.id] }),
  business: one(businesses, { fields: [pitchApplications.businessId], references: [businesses.id] }),
  competitionEvent: one(pitchCompetitionEvents, { fields: [pitchApplications.competitionEventId], references: [pitchCompetitionEvents.id] }),
  files: many(pitchApplicationFiles),
}));

export const pitchApplicationFilesRelations = relations(pitchApplicationFiles, ({ one }) => ({
  application: one(pitchApplications, { fields: [pitchApplicationFiles.applicationId], references: [pitchApplications.id] }),
}));

export const pitchPhotosRelations = relations(pitchPhotos, ({ one }) => ({
  user: one(users, { fields: [pitchPhotos.userId], references: [users.id] }),
}));

export const pitchWinnersRelations = relations(pitchWinners, ({ one }) => ({
  user: one(users, { fields: [pitchWinners.userId], references: [users.id] }),
  competitionEvent: one(pitchCompetitionEvents, { fields: [pitchWinners.competitionEventId], references: [pitchCompetitionEvents.id] }),
}));

export const businessToCompetitionRelations = relations(businessToCompetition, ({ one }) => ({
  business: one(businesses, {
    fields: [businessToCompetition.businessId],
    references: [businesses.id],
  }),
  competitionEvent: one(pitchCompetitionEvents, {
    fields: [businessToCompetition.competitionEventId],
    references: [pitchCompetitionEvents.id],
  }),
}));

export const passwordResetTokensRelations = relations(passwordResetTokens, ({ one }) => ({
  user: one(users, { fields: [passwordResetTokens.userId], references: [users.id] }),
}));

export const clientIntakeFormsRelations = relations(clientIntakeForms, ({ one }) => ({
  user: one(users, {
    fields: [clientIntakeForms.userId],
    references: [users.id],
  }),
}));

export const cohortsRelations = relations(cohorts, ({ one, many }) => ({
  createdBy: one(users, { fields: [cohorts.createdById], references: [users.id] }),
  waitlist: many(cohortWaitlist),
}));

export const cohortWaitlistRelations = relations(cohortWaitlist, ({ one }) => ({
  cohort: one(cohorts, { fields: [cohortWaitlist.cohortId], references: [cohorts.id] }),
  user: one(users, { fields: [cohortWaitlist.userId], references: [users.id] }),
}));

export const supportRequestsRelations = relations(supportRequests, ({ one }) => ({
  user: one(users, { fields: [supportRequests.userId], references: [users.id], relationName: 'support_requester' }),
  business: one(businesses, { fields: [supportRequests.businessId], references: [businesses.id] }),
  assignedTo: one(users, { fields: [supportRequests.assignedToId], references: [users.id], relationName: 'support_assignee' }),
}));

export const resourcesRelations = relations(resources, ({ one }) => ({
  createdBy: one(users, { fields: [resources.createdById], references: [users.id] }),
}));

export const documentsRelations = relations(documents, ({ one }) => ({
  owner: one(users, { fields: [documents.ownerId], references: [users.id], relationName: 'document_owner' }),
  business: one(businesses, { fields: [documents.businessId], references: [businesses.id] }),
  uploadedBy: one(users, { fields: [documents.uploadedById], references: [users.id], relationName: 'document_uploader' }),
  reviewedBy: one(users, { fields: [documents.reviewedById], references: [users.id], relationName: 'document_reviewer' }),
}));

export const lessonProgressRelations = relations(lessonProgress, ({ one }) => ({
  user: one(users, { fields: [lessonProgress.userId], references: [users.id] }),
  lesson: one(lessons, { fields: [lessonProgress.lessonId], references: [lessons.id] }),
}));

export const courseAttachmentsRelations = relations(courseAttachments, ({ one }) => ({
  class: one(classes, { fields: [courseAttachments.classId], references: [classes.id] }),
  lesson: one(lessons, { fields: [courseAttachments.lessonId], references: [lessons.id] }),
}));

export const assignmentsRelations = relations(assignments, ({ one, many }) => ({
  class: one(classes, { fields: [assignments.classId], references: [classes.id] }),
  lesson: one(lessons, { fields: [assignments.lessonId], references: [lessons.id] }),
  submissions: many(assignmentSubmissions),
}));

export const assignmentSubmissionsRelations = relations(assignmentSubmissions, ({ one }) => ({
  assignment: one(assignments, { fields: [assignmentSubmissions.assignmentId], references: [assignments.id] }),
  user: one(users, { fields: [assignmentSubmissions.userId], references: [users.id], relationName: 'submission_author' }),
  cohort: one(cohorts, { fields: [assignmentSubmissions.cohortId], references: [cohorts.id] }),
  gradedBy: one(users, { fields: [assignmentSubmissions.gradedById], references: [users.id], relationName: 'submission_grader' }),
}));

export type PitchEventSettings = InferSelectModel<typeof pitchEventSettings>;
export type PitchQuestion = InferSelectModel<typeof pitchQuestions>;
export type PitchApplication = InferSelectModel<typeof pitchApplications>;
export type PitchApplicationFile = InferSelectModel<typeof pitchApplicationFiles>;
export type PitchPhoto = InferSelectModel<typeof pitchPhotos>;
export type Certificate = InferSelectModel<typeof certificates>;
export type QuizResult = InferSelectModel<typeof quizResults>;
export type Partner = InferSelectModel<typeof partners>;
export type PartnerReferral = InferSelectModel<typeof partnerReferrals>;

// --- Notifications ---
/** A post from the team that shows on everyone's Notifications page. */
export const announcements = pgTable('announcements', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  linkUrl: text('link_url'),
  audience: text('audience').notNull().default('everyone'), // everyone | members | team
  authorId: integer('author_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Something that happened for one person, e.g. "You've been chosen to pitch". */
export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  body: text('body'),
  href: text('href'), // a path inside the portal
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** When each person last opened the Notifications page. Anything newer counts as unread. */
export const notificationSeen = pgTable('notification_seen', {
  userId: integer('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  seenAt: timestamp('seen_at', { withTimezone: true }).notNull().defaultNow(),
});

// --- Calls with the team ---
/**
 * A time the team has opened for a call. kind + refId say what it is for:
 *   pitch   -> pitch_competition_events.id (people chosen to pitch)
 *   support -> support_requests.id (the member who asked)
 *   class   -> classes.id (members enrolled)
 * isGroup: one call for everyone eligible (no booking). Otherwise one person books it.
 */
export const callSlots = pgTable('call_slots', {
  id: serial('id').primaryKey(),
  kind: text('kind').notNull(),
  refId: integer('ref_id').notNull(),
  hostId: integer('host_id').references(() => users.id, { onDelete: 'set null' }),
  withUserIds: integer('with_user_ids').array(), // every team member on the call; hostId is the first of them
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  durationMin: integer('duration_min').notNull().default(30),
  isGroup: boolean('is_group').notNull().default(false),
  location: text('location'), // typed by the team: a link, phone number or address
  note: text('note'),
  // Filled by the Zoom integration once it exists.
  videoProvider: text('video_provider'),
  videoMeetingId: text('video_meeting_id'),
  videoJoinUrl: text('video_join_url'),
  // Filled by the Google Calendar integration once it exists (the host's event).
  calendarProvider: text('calendar_provider'),
  calendarEventId: text('calendar_event_id'),
  cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
  createdById: integer('created_by_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** A member taking one of the open times. */
export const callBookings = pgTable('call_bookings', {
  id: serial('id').primaryKey(),
  slotId: integer('slot_id').notNull().references(() => callSlots.id, { onDelete: 'cascade' }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  calendarEventId: text('calendar_event_id'), // the member's calendar invite, once Google is connected
  cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
