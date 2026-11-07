package store

import (
	"context"
	"crypto/rand"
	"encoding/hex"

	"golang.org/x/crypto/bcrypt"
)

type demoOperator struct {
	email, name, category, gender, education, about string
	age, experience                                 int
	price                                           int64
	rating                                          float64
	reviews                                         int
	online                                          bool
}

var demoOperators = []demoOperator{
	{"anna@demo.onix", "Анна Соколова", "psychology", "female", "МГУ, факультет психологии",
		"Когнитивно-поведенческая терапия. Тревога, выгорание, отношения. Помогаю найти опору и вернуть ощущение контроля.",
		34, 9, 6000, 4.9, 312, true},
	{"mikhail@demo.onix", "Михаил Орлов", "psychology", "male", "СПбГУ, клиническая психология",
		"Кризисные состояния, утрата, семейные конфликты. Работаю бережно и без оценок.", 41, 15, 8000, 4.8, 204, true},
	{"elena@demo.onix", "Елена Ветрова", "coaching", "female", "ICF, сертифицированный коуч",
		"Цели, мотивация, смена профессии. Разберём, что мешает двигаться, и составим план.", 29, 5, 4500, 4.7, 88, false},
	{"sergey@demo.onix", "Сергей Иванов", "plumbing", "male", "",
		"Покажите по видео, что протекает — подскажу, как устранить самому или что купить.", 46, 22, 3000, 4.9, 541, true},
	{"olga@demo.onix", "Ольга Лебедева", "law", "female", "МГЮА им. Кутафина",
		"Семейное и жилищное право, защита прав потребителей. Коротко и по делу.", 36, 11, 7000, 4.8, 156, true},
}

// SeedDemo inserts demo operators once (dev only). Their passwords are random
// and never printed, so the accounts cannot be logged into.
func (s *Store) SeedDemo(ctx context.Context) error {
	for _, d := range demoOperators {
		buf := make([]byte, 24)
		if _, err := rand.Read(buf); err != nil {
			return err
		}
		hash, err := bcrypt.GenerateFromPassword([]byte(hex.EncodeToString(buf)), bcrypt.DefaultCost)
		if err != nil {
			return err
		}
		var id string
		err = s.db.QueryRow(ctx,
			`INSERT INTO users (role, email, password_hash, name, age, gender, about)
			 VALUES ('operator', $1, $2, $3, $4, $5, $6) ON CONFLICT (email) DO NOTHING RETURNING id`,
			d.email, string(hash), d.name, d.age, d.gender, d.about).Scan(&id)
		if err != nil {
			if notFound(err) == ErrNotFound {
				continue // already seeded
			}
			return err
		}
		if _, err := s.db.Exec(ctx,
			`INSERT INTO operator_profiles (user_id, category, education, experience_years, online, price_per_minute, rating, reviews_count)
			 VALUES ($1, $2, NULLIF($3, ''), $4, $5, $6, $7, $8)`,
			id, d.category, d.education, d.experience, d.online, d.price, d.rating, d.reviews); err != nil {
			return err
		}
	}
	return nil
}
