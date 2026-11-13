// Package model holds domain types. JSON field names match the mobile app.
// Money is always int64 kopecks; timestamps are Unix milliseconds.
package model

import "time"

const (
	RoleClient   = "client"
	RoleOperator = "operator"
	RoleAdmin    = "admin"
)

var Categories = map[string]bool{
	"psychology": true, "coaching": true, "plumbing": true,
	"electrics": true, "repair": true, "law": true,
}

var Genders = map[string]bool{"male": true, "female": true, "other": true}

type OperatorProfile struct {
	VerificationStatus string  `json:"verificationStatus"`
	VerificationNote   string  `json:"verificationNote,omitempty"`
	AcceptsCalls       bool    `json:"acceptsCalls"`
	AcceptsChat        bool    `json:"acceptsChat"`
	PricePerMessage    int64   `json:"pricePerMessage"`
	Category           string  `json:"category"`
	Education          *string `json:"education,omitempty"`
	ExperienceYears    *int    `json:"experienceYears,omitempty"`
	Online             bool    `json:"online"`
	PricePerMinute     int64   `json:"pricePerMinute"`
	Rating             float64 `json:"rating"`
	ReviewsCount       int     `json:"reviewsCount"`
	Earned             *int64  `json:"earned,omitempty"`
	// Per-viewer flags, filled for listings.
	Busy     bool `json:"busy"`
	Favorite bool `json:"favorite"`
}

type User struct {
	AuthVersion int     `json:"-"`
	ID          string  `json:"id"`
	Role        string  `json:"role"`
	Email       string  `json:"email,omitempty"`
	Name        string  `json:"name"`
	AvatarURL   *string `json:"avatarUri,omitempty"`
	Age         *int    `json:"age,omitempty"`
	Gender      *string `json:"gender,omitempty"`
	About       *string `json:"about,omitempty"`
	CreatedAt   int64   `json:"createdAt"`
	Balance     *int64  `json:"balance,omitempty"`

	// Moderation; only returned to the user themselves and to admins.
	BlockedAt     *int64  `json:"blockedAt,omitempty"`
	BlockedReason *string `json:"blockedReason,omitempty"`

	*OperatorProfile
}

// ProfileComplete reports whether an operator may go online.
func (u *User) ProfileComplete() bool {
	return u.Age != nil && u.Gender != nil && u.About != nil && *u.About != ""
}

// Public strips private fields before showing a user to someone else.
func (u User) Public() User {
	u.Email = ""
	u.Balance = nil
	u.BlockedAt = nil
	u.BlockedReason = nil
	if u.OperatorProfile != nil {
		p := *u.OperatorProfile
		p.Earned = nil
		p.VerificationNote = ""
		u.OperatorProfile = &p
	}
	return u
}

type Review struct {
	ID         string  `json:"id"`
	AuthorName string  `json:"authorName"`
	Rating     int     `json:"rating"`
	Comment    *string `json:"comment,omitempty"`
	CreatedAt  int64   `json:"createdAt"`
}

type Transaction struct {
	ID        string  `json:"id"`
	UserID    string  `json:"userId"`
	Type      string  `json:"type"`
	Amount    int64   `json:"amount"`
	Title     string  `json:"title"`
	CallID    *string `json:"callId,omitempty"`
	CreatedAt int64   `json:"createdAt"`
}

const (
	CallRinging  = "ringing"
	CallActive   = "active"
	CallEnded    = "ended"
	CallDeclined = "declined"
	CallMissed   = "missed"
	CallCanceled = "canceled"
)

type Call struct {
	FeePercent     int64   `json:"feePercent"`
	ID             string  `json:"id"`
	Channel        string  `json:"channel"`
	ClientID       string  `json:"clientId"`
	ClientName     string  `json:"clientName"`
	ClientAvatar   *string `json:"clientAvatarUri,omitempty"`
	OperatorID     string  `json:"operatorId"`
	OperatorName   string  `json:"operatorName"`
	OperatorAvatar *string `json:"operatorAvatarUri,omitempty"`
	Kind           string  `json:"kind"`
	Status         string  `json:"status"`
	PricePerMinute int64   `json:"pricePerMinute"`
	BilledSeconds  int     `json:"billedSeconds"`
	Total          int64   `json:"total"`
	OperatorShare  int64   `json:"operatorShare"`
	Refunded       int64   `json:"refunded"`
	EndReason      *string `json:"endReason,omitempty"`
	Reviewed       bool    `json:"reviewed"`
	CreatedAt      int64   `json:"createdAt"`
	StartedAt      *int64  `json:"startedAt,omitempty"`
	EndedAt        *int64  `json:"endedAt,omitempty"`
}

// ICEServer is one entry of an RTCPeerConnection iceServers list.
type ICEServer struct {
	URLs       string `json:"urls"`
	Username   string `json:"username,omitempty"`
	Credential string `json:"credential,omitempty"`
}

// Join is what a participant needs to open a WebRTC peer connection.
// Signaling (offer, answer, ICE) travels over the existing WebSocket.
type Join struct {
	CallID     string      `json:"callId"`
	IceServers []ICEServer `json:"iceServers"`
}

type Lesson struct {
	ID          string    `json:"id"`
	Title       string    `json:"title"`
	Author      string    `json:"author"`
	Category    string    `json:"category"`
	DurationMin int       `json:"durationMin"`
	VideoURL    string    `json:"videoUrl"`
	Cover       [2]string `json:"cover"`
	Description string    `json:"description"`
}

func Millis(t time.Time) int64 { return t.UnixMilli() }

func MillisPtr(t *time.Time) *int64 {
	if t == nil {
		return nil
	}
	v := t.UnixMilli()
	return &v
}

// CostFor is what a call costs after `seconds` of talk at `pricePerMinute`
// kopecks: rounded up to a whole kopeck. Billing charges the difference
// between consecutive values, so rounding never accumulates. The app uses the
// same formula to show live spending.
func CostFor(pricePerMinute int64, seconds int) int64 {
	return (pricePerMinute*int64(seconds) + 59) / 60
}

// OperatorShare is the operator's part of a call total after the platform fee.
func OperatorShare(total, feePercent int64) int64 {
	return total * (100 - feePercent) / 100
}

// AffordableSeconds is the largest s ≥ from such that CostFor(s) - CostFor(from) ≤ budget.
func AffordableSeconds(pricePerMinute int64, from int, budget int64) int {
	if pricePerMinute <= 0 {
		return from
	}
	limit := budget + CostFor(pricePerMinute, from)
	return int(limit * 60 / pricePerMinute)
}

// CallEvent is one line of a call's support timeline.
type CallEvent struct {
	ID      int64          `json:"id"`
	At      int64          `json:"at"`
	Source  string         `json:"source"` // server | client | operator | admin
	Type    string         `json:"type"`
	Details map[string]any `json:"details"`
}

var ReportReasons = map[string]bool{
	"rude": true, "no_help": true, "technical": true, "fraud": true,
	"inappropriate": true, "billing": true, "other": true,
}

type Report struct {
	ID           string  `json:"id"`
	CallID       string  `json:"callId"`
	ReporterID   string  `json:"reporterId"`
	ReporterName string  `json:"reporterName"`
	ReporterRole string  `json:"reporterRole"`
	ReportedID   string  `json:"reportedId"`
	ReportedName string  `json:"reportedName"`
	Reason       string  `json:"reason"`
	Comment      *string `json:"comment,omitempty"`
	Status       string  `json:"status"` // open | resolved | rejected
	Resolution   *string `json:"resolution,omitempty"`
	RefundAmount int64   `json:"refundAmount"`
	CreatedAt    int64   `json:"createdAt"`
	ResolvedAt   *int64  `json:"resolvedAt,omitempty"`
	// Call summary for the moderator.
	CallTotal    int64 `json:"callTotal"`
	CallSeconds  int   `json:"callSeconds"`
	CallRefunded int64 `json:"callRefunded"`
}

type AuditEntry struct {
	ID        int64          `json:"id"`
	At        int64          `json:"at"`
	ActorID   *string        `json:"actorId,omitempty"`
	ActorName *string        `json:"actorName,omitempty"`
	Action    string         `json:"action"`
	TargetID  *string        `json:"targetId,omitempty"`
	Details   map[string]any `json:"details"`
}

type Stats struct {
	Clients         int   `json:"clients"`
	Operators       int   `json:"operators"`
	OperatorsOnline int   `json:"operatorsOnline"`
	CallsLive       int   `json:"callsLive"`
	CallsToday      int   `json:"callsToday"`
	RevenueToday    int64 `json:"revenueToday"`
	FeeToday        int64 `json:"feeToday"`
	RevenueTotal    int64 `json:"revenueTotal"`
	FeeTotal        int64 `json:"feeTotal"`
	TopUpsToday     int64 `json:"topUpsToday"`
	OpenReports     int   `json:"openReports"`
	BlockedUsers    int   `json:"blockedUsers"`
}

type CategoryCount struct {
	Total  int `json:"total"`
	Online int `json:"online"`
}

// PublicStats is shown on the public website.
type PublicStats struct {
	Operators       int                      `json:"operators"`
	OperatorsOnline int                      `json:"operatorsOnline"`
	Reviews         int                      `json:"reviews"`
	AvgRating       float64                  `json:"avgRating"`
	Consultations   int                      `json:"consultations"`
	Categories      map[string]CategoryCount `json:"categories"`
}
