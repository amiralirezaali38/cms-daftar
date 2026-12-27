package models

import (
	"database/sql/driver"
	"encoding/json"
	"errors"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type UserRole string

const (
	RoleOwner       UserRole = "OWNER"
	RoleTechPartner UserRole = "TECH_PARTNER"
	RoleSecretary   UserRole = "SECRETARY"
	RoleIntern      UserRole = "INTERN"
)

type OwnerRole string

const (
	OwnerOffice  OwnerRole = "OFFICE"
	OwnerClient  OwnerRole = "CLIENT"
	OwnerOrg     OwnerRole = "ORG"
	OwnerPartner OwnerRole = "PARTNER"
)

type ProjectStatus string

const (
	ProjectStatusActive         ProjectStatus = "ACTIVE"
	ProjectStatusWaitingClient  ProjectStatus = "WAITING_CLIENT"
	ProjectStatusWaitingOrg     ProjectStatus = "WAITING_ORG"
	ProjectStatusWaitingPartner ProjectStatus = "WAITING_PARTNER"
	ProjectStatusOnHold         ProjectStatus = "ON_HOLD"
	ProjectStatusCompleted      ProjectStatus = "COMPLETED"
	ProjectStatusArchived       ProjectStatus = "ARCHIVED"
)

type ProjectPriority string

const (
	PriorityNormal ProjectPriority = "NORMAL"
	PriorityVIP    ProjectPriority = "VIP"
)

type StepStatus string

const (
	StepStatusPending        StepStatus = "PENDING"
	StepStatusInProgress     StepStatus = "IN_PROGRESS"
	StepStatusWaitingClient  StepStatus = "WAITING_CLIENT"
	StepStatusWaitingOrg     StepStatus = "WAITING_ORG"
	StepStatusWaitingPartner StepStatus = "WAITING_PARTNER"
	StepStatusCompleted      StepStatus = "COMPLETED"
	StepStatusSkipped        StepStatus = "SKIPPED"
)

type CalendarEventType string

const (
	EventVisit     CalendarEventType = "VISIT"
	EventDeadline  CalendarEventType = "DEADLINE"
	EventOrgReview CalendarEventType = "ORG_REVIEW"
	EventMeeting   CalendarEventType = "MEETING"
)

// JSONB represents a PostgreSQL JSONB column mapped to map[string]any
type JSONB map[string]any

func (j JSONB) Value() (driver.Value, error) {
	if j == nil {
		return "{}", nil
	}
	b, err := json.Marshal(j)
	if err != nil {
		return nil, err
	}
	return string(b), nil
}

func (j *JSONB) Scan(value any) error {
	if value == nil {
		*j = JSONB{}
		return nil
	}
	var bytes []byte
	switch v := value.(type) {
	case []byte:
		bytes = v
	case string:
		bytes = []byte(v)
	default:
		return errors.New("unsupported type for JSONB")
	}
	if len(bytes) == 0 {
		*j = JSONB{}
		return nil
	}
	return json.Unmarshal(bytes, j)
}

type Setting struct {
	Key       string    `gorm:"primaryKey;size:128" json:"key"`
	Value     JSONB     `gorm:"type:jsonb;not null;default:'{}'" json:"value"`
	UpdatedAt time.Time `json:"updated_at"`
}

func (Setting) TableName() string { return "settings" }

type User struct {
	ID           uuid.UUID `gorm:"type:uuid;primaryKey" json:"id"`
	Name         string    `gorm:"size:120;not null" json:"name"`
	Username     string    `gorm:"size:80;uniqueIndex;not null" json:"username"`
	Phone        string    `gorm:"size:32" json:"phone"`
	PasswordHash string    `gorm:"size:255;not null" json:"-"`
	Role         UserRole  `gorm:"size:32;not null;default:'OWNER'" json:"role"`
	LicenseNo    string    `gorm:"size:64" json:"license_no"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
}

func (u *User) BeforeCreate(tx *gorm.DB) error {
	if u.ID == uuid.Nil {
		u.ID = uuid.New()
	}
	return nil
}

func (User) TableName() string { return "users" }

type AuditLog struct {
	ID         uuid.UUID  `gorm:"type:uuid;primaryKey" json:"id"`
	UserID     *uuid.UUID `gorm:"type:uuid;index" json:"user_id"`
	IP         string     `gorm:"size:64;not null" json:"ip"`
	Action     string     `gorm:"size:100;not null;index" json:"action"`
	EntityType string     `gorm:"size:64;not null" json:"entity_type"`
	EntityID   string     `gorm:"size:128" json:"entity_id"`
	MetaJSON   JSONB      `gorm:"type:jsonb;not null;default:'{}'" json:"meta_json"`
	CreatedAt  time.Time  `gorm:"index" json:"created_at"`
}

func (a *AuditLog) BeforeCreate(tx *gorm.DB) error {
	if a.ID == uuid.Nil {
		a.ID = uuid.New()
	}
	return nil
}

func (AuditLog) TableName() string { return "audit_logs" }

type License struct {
	ID         uuid.UUID  `gorm:"type:uuid;primaryKey" json:"id"`
	LicenseKey string     `gorm:"size:128;uniqueIndex;not null" json:"license_key"`
	Status     string     `gorm:"size:32;not null;default:'DEV_BYPASS'" json:"status"`
	Plan       string     `gorm:"size:64;not null;default:'PRO'" json:"plan"`
	IsDevMode  bool       `gorm:"not null;default:true" json:"is_dev_mode"`
	ExpiresAt  *time.Time `json:"expires_at"`
	MetaJSON   JSONB      `gorm:"type:jsonb;not null;default:'{}'" json:"meta_json"`
	CreatedAt  time.Time  `json:"created_at"`
	UpdatedAt  time.Time  `json:"updated_at"`
}

func (l *License) BeforeCreate(tx *gorm.DB) error {
	if l.ID == uuid.Nil {
		l.ID = uuid.New()
	}
	return nil
}

func (License) TableName() string { return "license" }

// ==================== PHASE 2 MODELS ====================

type WorkflowTemplate struct {
	ID          uuid.UUID              `gorm:"type:uuid;primaryKey" json:"id"`
	Name        string                 `gorm:"size:160;not null" json:"name"`
	Slug        string                 `gorm:"size:100;uniqueIndex;not null" json:"slug"`
	Description string                 `gorm:"type:text" json:"description"`
	IsSystem    bool                   `gorm:"not null;default:false" json:"is_system"`
	IsActive    bool                   `gorm:"not null;default:true" json:"is_active"`
	CreatedBy   *uuid.UUID             `gorm:"type:uuid" json:"created_by"`
	Steps       []WorkflowTemplateStep `gorm:"foreignKey:TemplateID;constraint:OnDelete:CASCADE" json:"steps"`
	CreatedAt   time.Time              `json:"created_at"`
	UpdatedAt   time.Time              `json:"updated_at"`
}

func (w *WorkflowTemplate) BeforeCreate(tx *gorm.DB) error {
	if w.ID == uuid.Nil {
		w.ID = uuid.New()
	}
	return nil
}

func (WorkflowTemplate) TableName() string { return "workflow_templates" }

type WorkflowTemplateStep struct {
	ID                     uuid.UUID `gorm:"type:uuid;primaryKey" json:"id"`
	TemplateID             uuid.UUID `gorm:"type:uuid;index;not null" json:"template_id"`
	Title                  string    `gorm:"size:160;not null" json:"title"`
	Description            string    `gorm:"type:text" json:"description"`
	OrderIndex             int       `gorm:"not null;default:0" json:"order_index"`
	WeightPercent          int       `gorm:"not null;default:0" json:"weight_percent"`
	EstimatedDays          int       `gorm:"not null;default:3" json:"estimated_days"`
	IsParallel             bool      `gorm:"not null;default:false" json:"is_parallel"`
	DefaultOwnerRole       OwnerRole `gorm:"size:32;not null;default:'OFFICE'" json:"default_owner_role"`
	RequiresClientApproval bool      `gorm:"not null;default:false" json:"requires_client_approval"`
	RequiresFile           bool      `gorm:"not null;default:false" json:"requires_file"`
	CreatedAt              time.Time `json:"created_at"`
	UpdatedAt              time.Time `json:"updated_at"`
}

func (s *WorkflowTemplateStep) BeforeCreate(tx *gorm.DB) error {
	if s.ID == uuid.Nil {
		s.ID = uuid.New()
	}
	return nil
}

func (WorkflowTemplateStep) TableName() string { return "workflow_template_steps" }

type Project struct {
	ID               uuid.UUID       `gorm:"type:uuid;primaryKey" json:"id"`
	Code             string          `gorm:"size:40;uniqueIndex;not null" json:"code"`
	Title            string          `gorm:"size:200;not null" json:"title"`
	ClientName       string          `gorm:"size:140;not null" json:"client_name"`
	ClientNationalID string          `gorm:"size:20;index" json:"client_national_id"`
	ClientPhone      string          `gorm:"size:32;index" json:"client_phone"`
	Address          string          `gorm:"type:text" json:"address"`
	AreaSqm          float64         `gorm:"not null;default:0" json:"area_sqm"`
	Floors           int             `gorm:"not null;default:1" json:"floors"`
	UsageType        string          `gorm:"size:64;not null;default:'مسکونی'" json:"usage_type"`
	TemplateID       *uuid.UUID      `gorm:"type:uuid;index" json:"template_id"`
	Status           ProjectStatus   `gorm:"size:32;not null;default:'ACTIVE';index" json:"status"`
	Priority         ProjectPriority `gorm:"size:16;not null;default:'NORMAL';index" json:"priority"`
	ManualOrder      int             `gorm:"not null;default:0;index" json:"manual_order"`
	ProgressPercent  int             `gorm:"not null;default:0" json:"progress_percent"`
	BallInCourt      OwnerRole       `gorm:"size:32;not null;default:'OFFICE';index" json:"ball_in_court"`
	DueDate          *time.Time      `json:"due_date"`
	AccessToken      string          `gorm:"size:96;uniqueIndex;not null" json:"access_token"`
	QueueRank        int             `gorm:"-" json:"queue_rank,omitempty"`
	Steps            []ProjectStep   `gorm:"foreignKey:ProjectID;constraint:OnDelete:CASCADE" json:"steps,omitempty"`
	CreatedAt        time.Time       `gorm:"index" json:"created_at"`
	UpdatedAt        time.Time       `json:"updated_at"`
}

func (p *Project) BeforeCreate(tx *gorm.DB) error {
	if p.ID == uuid.Nil {
		p.ID = uuid.New()
	}
	return nil
}

func (Project) TableName() string { return "projects" }

type ProjectStep struct {
	ID                     uuid.UUID  `gorm:"type:uuid;primaryKey" json:"id"`
	ProjectID              uuid.UUID  `gorm:"type:uuid;index;not null" json:"project_id"`
	Title                  string     `gorm:"size:160;not null" json:"title"`
	Description            string     `gorm:"type:text" json:"description"`
	OrderIndex             int        `gorm:"not null;default:0" json:"order_index"`
	WeightPercent          int        `gorm:"not null;default:0" json:"weight_percent"`
	EstimatedDays          int        `gorm:"not null;default:3" json:"estimated_days"`
	IsParallel             bool       `gorm:"not null;default:false" json:"is_parallel"`
	Status                 StepStatus `gorm:"size:32;not null;default:'PENDING'" json:"status"`
	BallInCourt            OwnerRole  `gorm:"size:32;not null;default:'OFFICE'" json:"ball_in_court"`
	RequiresClientApproval bool       `gorm:"not null;default:false" json:"requires_client_approval"`
	RequiresFile           bool       `gorm:"not null;default:false" json:"requires_file"`
	DueDate                *time.Time `json:"due_date"`
	CompletedAt            *time.Time `json:"completed_at"`
	Note                   string     `gorm:"type:text" json:"note"`
	InternalNote           string     `gorm:"type:text" json:"internal_note"`
	CreatedAt              time.Time  `json:"created_at"`
	UpdatedAt              time.Time  `json:"updated_at"`
}

func (s *ProjectStep) BeforeCreate(tx *gorm.DB) error {
	if s.ID == uuid.Nil {
		s.ID = uuid.New()
	}
	return nil
}

func (ProjectStep) TableName() string { return "project_steps" }

type CalendarEvent struct {
	ID        uuid.UUID         `gorm:"type:uuid;primaryKey" json:"id"`
	ProjectID *uuid.UUID        `gorm:"type:uuid;index" json:"project_id"`
	Title     string            `gorm:"size:200;not null" json:"title"`
	EventType CalendarEventType `gorm:"size:32;not null;default:'VISIT'" json:"event_type"`
	EventDate string            `gorm:"size:10;not null;index" json:"event_date"` // YYYY-MM-DD
	StartTime string            `gorm:"size:8" json:"start_time"`
	EndTime   string            `gorm:"size:8" json:"end_time"`
	Notes     string            `gorm:"type:text" json:"notes"`
	CreatedBy *uuid.UUID        `gorm:"type:uuid" json:"created_by"`
	Project   *Project          `gorm:"foreignKey:ProjectID" json:"project,omitempty"`
	CreatedAt time.Time         `json:"created_at"`
	UpdatedAt time.Time         `json:"updated_at"`
}

func (e *CalendarEvent) BeforeCreate(tx *gorm.DB) error {
	if e.ID == uuid.Nil {
		e.ID = uuid.New()
	}
	return nil
}

func (CalendarEvent) TableName() string { return "calendar_events" }

// ==================== PHASE 3 MODELS ====================

type DocumentCategory string

const (
	CatPlan       DocumentCategory = "PLAN"
	CatPlanP1     DocumentCategory = "PLAN_P1"
	CatPlanP2     DocumentCategory = "PLAN_P2"
	CatFacade     DocumentCategory = "FACADE"
	CatInterior   DocumentCategory = "INTERIOR"
	CatDetail     DocumentCategory = "DETAIL"
	CatStructural DocumentCategory = "STRUCTURAL"
	CatMechanical DocumentCategory = "MECHANICAL"
	CatElectrical DocumentCategory = "ELECTRICAL"
	CatRender     DocumentCategory = "RENDER"
	CatPermit     DocumentCategory = "PERMIT"
	CatClientDoc  DocumentCategory = "CLIENT_DOC"
	CatOther      DocumentCategory = "OTHER"
)

type DocumentVisibility string

const (
	VisClient     DocumentVisibility = "CLIENT"
	VisContractor DocumentVisibility = "CONTRACTOR"
	VisInternal   DocumentVisibility = "INTERNAL"
)

type DocumentStatus string

const (
	DocDraft             DocumentStatus = "DRAFT"
	DocPendingReview     DocumentStatus = "PENDING_REVIEW"
	DocApproved          DocumentStatus = "APPROVED"
	DocRevisionRequested DocumentStatus = "REVISION_REQUESTED"
)

type VersionStatus string

const (
	VerPending  VersionStatus = "PENDING"
	VerApproved VersionStatus = "APPROVED"
	VerRejected VersionStatus = "REJECTED"
)

type DrawingDocument struct {
	ID               uuid.UUID          `gorm:"type:uuid;primaryKey" json:"id"`
	ProjectID        uuid.UUID          `gorm:"type:uuid;index;not null" json:"project_id"`
	StepID           *uuid.UUID         `gorm:"type:uuid;index" json:"step_id"`
	Title            string             `gorm:"size:200;not null" json:"title"`
	Category         DocumentCategory   `gorm:"size:32;not null;default:'PLAN'" json:"category"`
	Visibility       DocumentVisibility `gorm:"size:24;not null;default:'CLIENT'" json:"visibility"`
	RevisionCount    int                `gorm:"not null;default:0" json:"revision_count"`
	CurrentVersionID *uuid.UUID         `gorm:"type:uuid" json:"current_version_id"`
	Status           DocumentStatus     `gorm:"size:32;not null;default:'PENDING_REVIEW'" json:"status"`
	CreatedBy        *uuid.UUID         `gorm:"type:uuid" json:"created_by"`
	Versions         []DrawingVersion   `gorm:"foreignKey:DocumentID;constraint:OnDelete:CASCADE" json:"versions"`
	OpenPinsCount    int                `gorm:"-" json:"open_pins_count"`
	CreatedAt        time.Time          `json:"created_at"`
	UpdatedAt        time.Time          `json:"updated_at"`
}

func (d *DrawingDocument) BeforeCreate(tx *gorm.DB) error {
	if d.ID == uuid.Nil {
		d.ID = uuid.New()
	}
	return nil
}

func (DrawingDocument) TableName() string { return "drawing_documents" }

type DrawingVersion struct {
	ID               uuid.UUID     `gorm:"type:uuid;primaryKey" json:"id"`
	DocumentID       uuid.UUID     `gorm:"type:uuid;index;not null" json:"document_id"`
	VersionNumber    int           `gorm:"not null;default:1" json:"version_number"`
	Label            string        `gorm:"size:120" json:"label"`
	Changelog        string        `gorm:"type:text" json:"changelog"`
	ChangeType       string        `gorm:"size:24;not null;default:'MINOR'" json:"change_type"` // MINOR | REDESIGN
	StandardFileName string        `gorm:"size:240" json:"standard_file_name"`
	CarriedOpenPins  int           `gorm:"not null;default:0" json:"carried_open_pins"`
	FileKey          string        `gorm:"size:300;not null" json:"file_key"`
	FileName         string        `gorm:"size:200;not null" json:"file_name"`
	FileExt          string        `gorm:"size:16;not null" json:"file_ext"`
	MimeType         string        `gorm:"size:100;not null" json:"mime_type"`
	FileSize         int64         `gorm:"not null;default:0" json:"file_size"`
	IsWatermarked    bool          `gorm:"not null;default:false" json:"is_watermarked"`
	Status           VersionStatus `gorm:"size:24;not null;default:'PENDING'" json:"status"`
	ReviewNote       string        `gorm:"type:text" json:"review_note"`
	ReviewedAt       *time.Time    `json:"reviewed_at"`
	UploadedBy       *uuid.UUID    `gorm:"type:uuid" json:"uploaded_by"`
	Pins             []DrawingPin  `gorm:"foreignKey:VersionID;constraint:OnDelete:CASCADE" json:"pins,omitempty"`
	OpenPinsCount    int           `gorm:"-" json:"open_pins_count"`
	CreatedAt        time.Time     `json:"created_at"`
}

func (v *DrawingVersion) BeforeCreate(tx *gorm.DB) error {
	if v.ID == uuid.Nil {
		v.ID = uuid.New()
	}
	return nil
}

func (DrawingVersion) TableName() string { return "drawing_versions" }

type DrawingPin struct {
	ID         uuid.UUID  `gorm:"type:uuid;primaryKey" json:"id"`
	VersionID  uuid.UUID  `gorm:"type:uuid;index;not null" json:"version_id"`
	PinNumber  int        `gorm:"not null;default:1" json:"pin_number"`
	PageNumber int        `gorm:"not null;default:1" json:"page_number"`
	XPercent   float64    `gorm:"not null" json:"x_percent"`
	YPercent   float64    `gorm:"not null" json:"y_percent"`
	Comment    string     `gorm:"type:text;not null" json:"comment"`
	IssueType  string     `gorm:"size:24;not null;default:'REVISION'" json:"issue_type"` // RFI | CLASH | REVISION | NOTE
	Priority   string     `gorm:"size:16;not null;default:'MEDIUM'" json:"priority"`     // LOW | MEDIUM | HIGH
	Discipline string     `gorm:"size:32" json:"discipline"`
	AssignedTo string     `gorm:"size:120" json:"assigned_to"`
	DueDate    *time.Time `json:"due_date"`
	AuthorType string     `gorm:"size:16;not null;default:'CLIENT'" json:"author_type"` // CLIENT | STAFF
	AuthorName string     `gorm:"size:120" json:"author_name"`
	IsResolved bool       `gorm:"not null;default:false" json:"is_resolved"`
	CreatedAt  time.Time  `json:"created_at"`
}

func (p *DrawingPin) BeforeCreate(tx *gorm.DB) error {
	if p.ID == uuid.Nil {
		p.ID = uuid.New()
	}
	return nil
}

func (DrawingPin) TableName() string { return "drawing_pins" }

type GuestShareLink struct {
	ID         uuid.UUID  `gorm:"type:uuid;primaryKey" json:"id"`
	ProjectID  uuid.UUID  `gorm:"type:uuid;index;not null" json:"project_id"`
	DocumentID *uuid.UUID `gorm:"type:uuid;index" json:"document_id"`
	Token      string     `gorm:"size:96;uniqueIndex;not null" json:"token"`
	Label      string     `gorm:"size:160" json:"label"`
	ExpiresAt  *time.Time `json:"expires_at"`
	IsRevoked  bool       `gorm:"not null;default:false" json:"is_revoked"`
	CreatedBy  *uuid.UUID `gorm:"type:uuid" json:"created_by"`
	CreatedAt  time.Time  `json:"created_at"`
}

func (g *GuestShareLink) BeforeCreate(tx *gorm.DB) error {
	if g.ID == uuid.Nil {
		g.ID = uuid.New()
	}
	return nil
}

func (GuestShareLink) TableName() string { return "guest_share_links" }

type ClientOtpSession struct {
	ID         uuid.UUID  `gorm:"type:uuid;primaryKey" json:"id"`
	ProjectID  uuid.UUID  `gorm:"type:uuid;index;not null" json:"project_id"`
	Phone      string     `gorm:"size:32;not null" json:"phone"`
	CodeHash   string     `gorm:"size:255;not null" json:"-"`
	ExpiresAt  time.Time  `json:"expires_at"`
	VerifiedAt *time.Time `json:"verified_at"`
	CreatedAt  time.Time  `json:"created_at"`
}

func (o *ClientOtpSession) BeforeCreate(tx *gorm.DB) error {
	if o.ID == uuid.Nil {
		o.ID = uuid.New()
	}
	return nil
}

func (ClientOtpSession) TableName() string { return "client_otp_sessions" }

// ==================== PHASE 4 MODELS ====================

type StampPosition string

const (
	StampBottomRight  StampPosition = "BOTTOM_RIGHT"
	StampBottomLeft   StampPosition = "BOTTOM_LEFT"
	StampBottomCenter StampPosition = "BOTTOM_CENTER"
	StampManual       StampPosition = "MANUAL"
)

type InspectionStatus string

const (
	InspectionApprovedContinue    InspectionStatus = "APPROVED_CONTINUE"
	InspectionRejectedFixRequired InspectionStatus = "REJECTED_FIX_REQUIRED"
)

type StampProfile struct {
	ID               uuid.UUID     `gorm:"type:uuid;primaryKey" json:"id"`
	UserID           uuid.UUID     `gorm:"type:uuid;index;not null" json:"user_id"`
	Title            string        `gorm:"size:140;not null" json:"title"`
	StampFileKey     string        `gorm:"size:300;not null" json:"stamp_file_key"`
	SignatureFileKey string        `gorm:"size:300" json:"signature_file_key"`
	DefaultPosition  StampPosition `gorm:"size:24;not null;default:'BOTTOM_LEFT'" json:"default_position"`
	IncludeDate      bool          `gorm:"not null;default:true" json:"include_date"`
	IncludeCode      bool          `gorm:"not null;default:true" json:"include_code"`
	FlattenPDF       bool          `gorm:"not null;default:true" json:"flatten_pdf"`
	IsActive         bool          `gorm:"not null;default:true" json:"is_active"`
	CreatedAt        time.Time     `json:"created_at"`
}

func (s *StampProfile) BeforeCreate(tx *gorm.DB) error {
	if s.ID == uuid.Nil {
		s.ID = uuid.New()
	}
	return nil
}

func (StampProfile) TableName() string { return "stamp_profiles" }

type StampApplicationLog struct {
	ID              uuid.UUID `gorm:"type:uuid;primaryKey" json:"id"`
	VersionID       uuid.UUID `gorm:"type:uuid;index;not null" json:"version_id"`
	ProjectID       uuid.UUID `gorm:"type:uuid;index;not null" json:"project_id"`
	AppliedByUserID uuid.UUID `gorm:"type:uuid;not null" json:"applied_by_user_id"`
	PositionJSON    JSONB     `gorm:"type:jsonb;not null;default:'{}'" json:"position_json"`
	Flattened       bool      `gorm:"not null;default:true" json:"flattened"`
	OutputFileKey   string    `gorm:"size:300;not null" json:"output_file_key"`
	CreatedAt       time.Time `json:"created_at"`
}

func (s *StampApplicationLog) BeforeCreate(tx *gorm.DB) error {
	if s.ID == uuid.Nil {
		s.ID = uuid.New()
	}
	return nil
}

func (StampApplicationLog) TableName() string { return "stamp_application_logs" }

type FieldInspection struct {
	ID              uuid.UUID              `gorm:"type:uuid;primaryKey" json:"id"`
	ProjectID       uuid.UUID              `gorm:"type:uuid;index;not null" json:"project_id"`
	StepID          *uuid.UUID             `gorm:"type:uuid;index" json:"step_id"`
	InspectorUserID uuid.UUID              `gorm:"type:uuid;not null" json:"inspector_user_id"`
	Status          InspectionStatus       `gorm:"size:32;not null;default:'APPROVED_CONTINUE'" json:"status"`
	Summary         string                 `gorm:"type:text;not null" json:"summary"`
	VoiceFileKey    string                 `gorm:"size:300" json:"voice_file_key"`
	Photos          []FieldInspectionPhoto `gorm:"foreignKey:InspectionID;constraint:OnDelete:CASCADE" json:"photos"`
	CreatedAt       time.Time              `json:"created_at"`
}

func (f *FieldInspection) BeforeCreate(tx *gorm.DB) error {
	if f.ID == uuid.Nil {
		f.ID = uuid.New()
	}
	return nil
}

func (FieldInspection) TableName() string { return "field_inspections" }

type FieldInspectionPhoto struct {
	ID           uuid.UUID `gorm:"type:uuid;primaryKey" json:"id"`
	InspectionID uuid.UUID `gorm:"type:uuid;index;not null" json:"inspection_id"`
	FileKey      string    `gorm:"size:300;not null" json:"file_key"`
	Caption      string    `gorm:"size:200" json:"caption"`
	OrderIndex   int       `gorm:"not null;default:0" json:"order_index"`
	CreatedAt    time.Time `json:"created_at"`
}

func (p *FieldInspectionPhoto) BeforeCreate(tx *gorm.DB) error {
	if p.ID == uuid.Nil {
		p.ID = uuid.New()
	}
	return nil
}

func (FieldInspectionPhoto) TableName() string { return "field_inspection_photos" }

// ==================== PHASE 5 MODELS ====================

type PartnerSpecialty string

const (
	SpecStructural PartnerSpecialty = "STRUCTURAL"
	SpecMechanical PartnerSpecialty = "MECHANICAL"
	SpecElectrical PartnerSpecialty = "ELECTRICAL"
	SpecSurvey     PartnerSpecialty = "SURVEY"
	SpecSoil       PartnerSpecialty = "SOIL"
	SpecFacade     PartnerSpecialty = "FACADE"
	SpecOther      PartnerSpecialty = "OTHER"
)

type AssignmentStatus string

const (
	AssignAssigned          AssignmentStatus = "ASSIGNED"
	AssignInProgress        AssignmentStatus = "IN_PROGRESS"
	AssignSubmitted         AssignmentStatus = "SUBMITTED"
	AssignRevisionRequested AssignmentStatus = "REVISION_REQUESTED"
	AssignApproved          AssignmentStatus = "APPROVED"
)

type PartnerEngineer struct {
	ID           uuid.UUID        `gorm:"type:uuid;primaryKey" json:"id"`
	Name         string           `gorm:"size:140;not null" json:"name"`
	Phone        string           `gorm:"size:32;not null" json:"phone"`
	Specialty    PartnerSpecialty `gorm:"size:32;not null;default:'STRUCTURAL'" json:"specialty"`
	LicenseNo    string           `gorm:"size:64" json:"license_no"`
	StampFileKey string           `gorm:"size:300" json:"stamp_file_key"`
	Notes        string           `gorm:"type:text" json:"notes"`
	IsActive     bool             `gorm:"not null;default:true" json:"is_active"`
	CreatedAt    time.Time        `json:"created_at"`
}

func (p *PartnerEngineer) BeforeCreate(tx *gorm.DB) error {
	if p.ID == uuid.Nil {
		p.ID = uuid.New()
	}
	return nil
}

func (PartnerEngineer) TableName() string { return "partner_engineers" }

type PartnerAssignment struct {
	ID               uuid.UUID        `gorm:"type:uuid;primaryKey" json:"id"`
	ProjectID        uuid.UUID        `gorm:"type:uuid;index;not null" json:"project_id"`
	StepID           *uuid.UUID       `gorm:"type:uuid;index" json:"step_id"`
	PartnerID        uuid.UUID        `gorm:"type:uuid;index;not null" json:"partner_id"`
	BaseVersionID    *uuid.UUID       `gorm:"type:uuid" json:"base_version_id"`
	ArchChangedAlert bool             `gorm:"not null;default:false" json:"arch_changed_alert"`
	QaChecked        bool             `gorm:"not null;default:false" json:"qa_checked"`
	QaChecklistJSON  JSONB            `gorm:"type:jsonb;not null;default:'{}'" json:"qa_checklist_json"`
	AccessToken      string           `gorm:"size:96;uniqueIndex;not null" json:"access_token"`
	Status           AssignmentStatus `gorm:"size:32;not null;default:'ASSIGNED'" json:"status"`
	DueDate          *time.Time       `json:"due_date"`
	BaseFileKeysJSON JSONB            `gorm:"type:jsonb;not null;default:'{}'" json:"base_file_keys_json"`
	OutputFileKey    string           `gorm:"size:300" json:"output_file_key"`
	OutputFileName   string           `gorm:"size:200" json:"output_file_name"`
	PartnerNote      string           `gorm:"type:text" json:"partner_note"`
	ManagerNote      string           `gorm:"type:text" json:"manager_note"`
	SubmittedAt      *time.Time       `json:"submitted_at"`
	ApprovedAt       *time.Time       `json:"approved_at"`
	Partner          *PartnerEngineer `gorm:"foreignKey:PartnerID" json:"partner,omitempty"`
	Project          *Project         `gorm:"foreignKey:ProjectID" json:"project,omitempty"`
	CreatedAt        time.Time        `json:"created_at"`
}

func (a *PartnerAssignment) BeforeCreate(tx *gorm.DB) error {
	if a.ID == uuid.Nil {
		a.ID = uuid.New()
	}
	return nil
}

func (PartnerAssignment) TableName() string { return "partner_assignments" }

type DraftApprovalItem struct {
	ID                uuid.UUID  `gorm:"type:uuid;primaryKey" json:"id"`
	ProjectID         uuid.UUID  `gorm:"type:uuid;index;not null" json:"project_id"`
	StepID            *uuid.UUID `gorm:"type:uuid" json:"step_id"`
	DocumentID        *uuid.UUID `gorm:"type:uuid" json:"document_id"`
	AssignmentID      *uuid.UUID `gorm:"type:uuid" json:"assignment_id"`
	SubmittedByUserID *uuid.UUID `gorm:"type:uuid" json:"submitted_by_user_id"`
	ItemType          string     `gorm:"size:32;not null" json:"item_type"` // DOCUMENT_VERSION | STEP_UPDATE | PARTNER_OUTPUT
	PayloadJSON       JSONB      `gorm:"type:jsonb;not null;default:'{}'" json:"payload_json"`
	Status            string     `gorm:"size:24;not null;default:'PENDING'" json:"status"` // PENDING | APPROVED | REJECTED
	ReviewerNote      string     `gorm:"type:text" json:"reviewer_note"`
	ReviewedByUserID  *uuid.UUID `gorm:"type:uuid" json:"reviewed_by_user_id"`
	ReviewedAt        *time.Time `json:"reviewed_at"`
	Project           *Project   `gorm:"foreignKey:ProjectID" json:"project,omitempty"`
	CreatedAt         time.Time  `json:"created_at"`
}

func (d *DraftApprovalItem) BeforeCreate(tx *gorm.DB) error {
	if d.ID == uuid.Nil {
		d.ID = uuid.New()
	}
	return nil
}

func (DraftApprovalItem) TableName() string { return "draft_approval_items" }

type VoiceNote struct {
	ID           uuid.UUID  `gorm:"type:uuid;primaryKey" json:"id"`
	ProjectID    uuid.UUID  `gorm:"type:uuid;index;not null" json:"project_id"`
	StepID       *uuid.UUID `gorm:"type:uuid;index" json:"step_id"`
	InspectionID *uuid.UUID `gorm:"type:uuid;index" json:"inspection_id"`
	AuthorUserID uuid.UUID  `gorm:"type:uuid;not null" json:"author_user_id"`
	FileKey      string     `gorm:"size:300;not null" json:"file_key"`
	DurationSec  int        `gorm:"not null;default:0" json:"duration_sec"`
	TranscriptHint string   `gorm:"type:text" json:"transcript_hint"`
	CreatedAt    time.Time  `json:"created_at"`
}

func (v *VoiceNote) BeforeCreate(tx *gorm.DB) error {
	if v.ID == uuid.Nil {
		v.ID = uuid.New()
	}
	return nil
}

func (VoiceNote) TableName() string { return "voice_notes" }

type SmsTemplate struct {
	ID           uuid.UUID `gorm:"type:uuid;primaryKey" json:"id"`
	EventKey     string    `gorm:"size:64;uniqueIndex;not null" json:"event_key"`
	PatternCode  string    `gorm:"size:64" json:"pattern_code"`
	BodyTemplate string    `gorm:"type:text;not null" json:"body_template"`
	IsActive     bool      `gorm:"not null;default:true" json:"is_active"`
}

func (s *SmsTemplate) BeforeCreate(tx *gorm.DB) error {
	if s.ID == uuid.Nil {
		s.ID = uuid.New()
	}
	return nil
}

func (SmsTemplate) TableName() string { return "sms_templates" }

type SmsLog struct {
	ID             uuid.UUID  `gorm:"type:uuid;primaryKey" json:"id"`
	ProjectID      *uuid.UUID `gorm:"type:uuid;index" json:"project_id"`
	RecipientPhone string     `gorm:"size:32;not null" json:"recipient_phone"`
	RecipientType  string     `gorm:"size:24;not null;default:'CLIENT'" json:"recipient_type"` // CLIENT | PARTNER | OWNER
	EventKey       string     `gorm:"size:64;not null" json:"event_key"`
	RenderedBody   string     `gorm:"type:text" json:"rendered_body"`
	Status         string     `gorm:"size:24;not null;default:'QUEUED'" json:"status"` // QUEUED | SENT | DELIVERED | FAILED
	ProviderRef    string     `gorm:"size:128" json:"provider_ref"`
	ErrorMsg       string     `gorm:"type:text" json:"error_msg"`
	SentAt         *time.Time `json:"sent_at"`
	CreatedAt      time.Time  `json:"created_at"`
}

func (s *SmsLog) BeforeCreate(tx *gorm.DB) error {
	if s.ID == uuid.Nil {
		s.ID = uuid.New()
	}
	return nil
}

func (SmsLog) TableName() string { return "sms_logs" }

// ==================== PHASE 6 MODELS ====================

type PortfolioProject struct {
	ID           uuid.UUID  `gorm:"type:uuid;primaryKey" json:"id"`
	ProjectID    *uuid.UUID `gorm:"type:uuid;index" json:"project_id"`
	Title        string     `gorm:"size:180;not null" json:"title"`
	Category     string     `gorm:"size:32;not null;default:'RESIDENTIAL'" json:"category"` // RESIDENTIAL | COMMERCIAL | VILLA | RENOVATION | OTHER
	AreaSqm      float64    `gorm:"not null;default:0" json:"area_sqm"`
	Floors       int        `gorm:"not null;default:1" json:"floors"`
	CityDistrict string     `gorm:"size:120" json:"city_district"`
	YearLabel    string     `gorm:"size:16" json:"year_label"`
	CoverFileKey string     `gorm:"size:300" json:"cover_file_key"`
	GalleryJSON  JSONB      `gorm:"type:jsonb;not null;default:'{}'" json:"gallery_json"`
	Summary      string     `gorm:"type:text" json:"summary"`
	IsFeatured   bool       `gorm:"not null;default:false" json:"is_featured"`
	IsPublished  bool       `gorm:"not null;default:true" json:"is_published"`
	SortOrder    int        `gorm:"not null;default:0" json:"sort_order"`
	CreatedAt    time.Time  `json:"created_at"`
}

func (p *PortfolioProject) BeforeCreate(tx *gorm.DB) error {
	if p.ID == uuid.Nil {
		p.ID = uuid.New()
	}
	return nil
}

func (PortfolioProject) TableName() string { return "portfolio_projects" }

type ConsultationLead struct {
	ID           uuid.UUID `gorm:"type:uuid;primaryKey" json:"id"`
	FullName     string    `gorm:"size:140;not null" json:"full_name"`
	Phone        string    `gorm:"size:32;not null" json:"phone"`
	UsageType    string    `gorm:"size:64" json:"usage_type"`
	AreaSqm      float64   `gorm:"not null;default:0" json:"area_sqm"`
	CityDistrict string    `gorm:"size:120" json:"city_district"`
	Message      string    `gorm:"type:text" json:"message"`
	Status       string    `gorm:"size:24;not null;default:'NEW'" json:"status"` // NEW | CONTACTED | CONVERTED | CLOSED
	CreatedAt    time.Time `json:"created_at"`
}

func (l *ConsultationLead) BeforeCreate(tx *gorm.DB) error {
	if l.ID == uuid.Nil {
		l.ID = uuid.New()
	}
	return nil
}

func (ConsultationLead) TableName() string { return "consultation_leads" }

// ==================== FINANCE MODELS ====================

type ProjectContract struct {
	ID          uuid.UUID  `gorm:"type:uuid;primaryKey" json:"id"`
	ProjectID   uuid.UUID  `gorm:"type:uuid;uniqueIndex;not null" json:"project_id"`
	TotalAmount int64      `gorm:"not null;default:0" json:"total_amount"`
	Currency    string     `gorm:"size:16;not null;default:'تومان'" json:"currency"`
	SignedAt    *time.Time `json:"signed_at"`
	Notes       string     `gorm:"type:text" json:"notes"`
	CreatedAt   time.Time  `json:"created_at"`
	UpdatedAt   time.Time  `json:"updated_at"`
}

func (c *ProjectContract) BeforeCreate(tx *gorm.DB) error {
	if c.ID == uuid.Nil {
		c.ID = uuid.New()
	}
	return nil
}

func (ProjectContract) TableName() string { return "project_contracts" }

type ProjectPayment struct {
	ID          uuid.UUID  `gorm:"type:uuid;primaryKey" json:"id"`
	ProjectID   uuid.UUID  `gorm:"type:uuid;index;not null" json:"project_id"`
	Title       string     `gorm:"size:160;not null" json:"title"`
	Amount      int64      `gorm:"not null;default:0" json:"amount"`
	EntryType   string     `gorm:"size:16;not null;default:'INCOME'" json:"entry_type"` // INCOME | EXPENSE
	DueDate     *time.Time `json:"due_date"`
	PaidAt      *time.Time `json:"paid_at"`
	Status      string     `gorm:"size:24;not null;default:'PENDING'" json:"status"` // PENDING | PAID | OVERDUE
	ReceiptNote string     `gorm:"type:text" json:"receipt_note"`
	CreatedAt   time.Time  `json:"created_at"`
}

func (p *ProjectPayment) BeforeCreate(tx *gorm.DB) error {
	if p.ID == uuid.Nil {
		p.ID = uuid.New()
	}
	return nil
}

func (ProjectPayment) TableName() string { return "project_payments" }

// LicenseState stores the active Ed25519 license token and anti-clock-rollback watermark
// protected by an HMAC-SHA256 integrity hash against direct database tampering.
type LicenseState struct {
	ID              string     `gorm:"primaryKey;size:32;default:'primary'" json:"id"`
	Token           string     `gorm:"type:text;not null" json:"token"`
	MaxSeenUnix     int64      `gorm:"not null;default:0" json:"max_seen_unix"`
	IntegrityHash   string     `gorm:"size:128;not null" json:"integrity_hash"`
	LastHeartbeatAt *time.Time `json:"last_heartbeat_at"`
	UpdatedAt       time.Time  `json:"updated_at"`
}

func (LicenseState) TableName() string { return "license_state" }

// PasswordResetToken stores short-lived bcrypt-hashed 6-digit OTPs for admin/staff password recovery.
type PasswordResetToken struct {
	ID        uuid.UUID  `gorm:"type:uuid;primaryKey" json:"id"`
	UserID    uuid.UUID  `gorm:"type:uuid;not null;index" json:"user_id"`
	Phone     string     `gorm:"size:32" json:"phone"`
	CodeHash  string     `gorm:"type:text;not null" json:"-"`
	Attempts  int        `gorm:"not null;default:0" json:"attempts"`
	ExpiresAt time.Time  `gorm:"not null;index" json:"expires_at"`
	UsedAt    *time.Time `json:"used_at"`
	CreatedAt time.Time  `json:"created_at"`
}

func (p *PasswordResetToken) BeforeCreate(tx *gorm.DB) error {
	if p.ID == uuid.Nil {
		p.ID = uuid.New()
	}
	return nil
}

func (PasswordResetToken) TableName() string { return "password_reset_tokens" }

func AutoMigrate(db *gorm.DB) error {
	return db.AutoMigrate(
		&Setting{},
		&User{},
		&AuditLog{},
		&License{},
		&LicenseState{},
		&PasswordResetToken{},
		&WorkflowTemplate{},
		&WorkflowTemplateStep{},
		&Project{},
		&ProjectStep{},
		&CalendarEvent{},
		&DrawingDocument{},
		&DrawingVersion{},
		&DrawingPin{},
		&GuestShareLink{},
		&ClientOtpSession{},
		&StampProfile{},
		&StampApplicationLog{},
		&FieldInspection{},
		&FieldInspectionPhoto{},
		&PartnerEngineer{},
		&PartnerAssignment{},
		&DraftApprovalItem{},
		&VoiceNote{},
		&SmsTemplate{},
		&SmsLog{},
		&PortfolioProject{},
		&ConsultationLead{},
		&ProjectContract{},
		&ProjectPayment{},
	)
}
