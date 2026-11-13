package model

type VerificationDocument struct {
	ID          string `json:"id"`
	UserID      string `json:"userId"`
	Filename    string `json:"filename"`
	StorageName string `json:"-"`
	MIME        string `json:"mime"`
	Size        int64  `json:"size"`
	CreatedAt   int64  `json:"createdAt"`
}
type Finance struct {
	Earned    int64 `json:"earned"`
	Reserved  int64 `json:"reserved"`
	Paid      int64 `json:"paid"`
	Available int64 `json:"available"`
	Debt      int64 `json:"debt"`
}
type Payout struct {
	ID               string `json:"id"`
	OperatorID       string `json:"operatorId"`
	Name             string `json:"name"`
	RequestKey       string `json:"requestKey"`
	Amount           int64  `json:"amount"`
	Phone            string `json:"phone"`
	Bank             string `json:"bank"`
	Recipient        string `json:"recipient"`
	Status           string `json:"status"`
	Note             string `json:"note"`
	PaymentReference string `json:"paymentReference"`
	CreatedAt        int64  `json:"createdAt"`
	ProcessedAt      *int64 `json:"processedAt"`
}
type SupportTicket struct {
	ID        string `json:"id"`
	UserID    string `json:"userId"`
	Name      string `json:"name"`
	Subject   string `json:"subject"`
	Kind      string `json:"kind"`
	Status    string `json:"status"`
	CreatedAt int64  `json:"createdAt"`
	UpdatedAt int64  `json:"updatedAt"`
}
type SupportMessage struct {
	ID         string `json:"id"`
	SenderID   string `json:"senderId"`
	SenderName string `json:"senderName"`
	Role       string `json:"role"`
	Body       string `json:"body"`
	CreatedAt  int64  `json:"createdAt"`
}
type Chat struct {
	ID              string `json:"id"`
	ClientID        string `json:"clientId"`
	ClientName      string `json:"clientName"`
	OperatorID      string `json:"operatorId"`
	OperatorName    string `json:"operatorName"`
	Status          string `json:"status"`
	PricePerMessage int64  `json:"pricePerMessage"`
	FeePercent      int64  `json:"feePercent"`
	Total           int64  `json:"total"`
	OperatorShare   int64  `json:"operatorShare"`
	Unread          int    `json:"unread"`
	CreatedAt       int64  `json:"createdAt"`
	UpdatedAt       int64  `json:"updatedAt"`
}
type ChatMessage struct {
	Created    bool   `json:"-"`
	Sequence   int64  `json:"sequence"`
	Refunded   bool   `json:"refunded"`
	ID         string `json:"id"`
	ChatID     string `json:"chatId"`
	SenderID   string `json:"senderId"`
	RequestKey string `json:"requestKey"`
	Body       string `json:"body"`
	Characters int    `json:"characters"`
	Units      int    `json:"units"`
	Cost       int64  `json:"cost"`
	CreatedAt  int64  `json:"createdAt"`
}
