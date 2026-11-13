package mailout

import (
	"crypto/tls"
	"fmt"
	"mime"
	"net"
	"net/mail"
	"net/smtp"
	"strconv"
	"strings"
	"time"
)

type SMTP struct {
	Host                 string
	Port                 int
	User, Password, From string
}

func (s *SMTP) Enabled() bool {
	_, err := mail.ParseAddress(s.From)
	return s.Host != "" && s.Port > 0 && err == nil
}
func (s *SMTP) SendReset(to, link string) error {
	from, err := mail.ParseAddress(s.From)
	if err != nil {
		return err
	}
	recipient, err := mail.ParseAddress(to)
	if err != nil {
		return err
	}
	address := net.JoinHostPort(s.Host, strconv.Itoa(s.Port))
	dialer := &net.Dialer{Timeout: 8 * time.Second}
	config := &tls.Config{ServerName: s.Host, MinVersion: tls.VersionTLS12}
	var conn net.Conn
	if s.Port == 465 {
		conn, err = tls.DialWithDialer(dialer, "tcp", address, config)
	} else {
		conn, err = dialer.Dial("tcp", address)
	}
	if err != nil {
		return err
	}
	defer conn.Close()
	conn.SetDeadline(time.Now().Add(15 * time.Second))
	client, err := smtp.NewClient(conn, s.Host)
	if err != nil {
		return err
	}
	defer client.Close()
	if s.Port != 465 {
		if ok, _ := client.Extension("STARTTLS"); !ok {
			return fmt.Errorf("SMTP server does not support STARTTLS")
		}
		if err = client.StartTLS(config); err != nil {
			return err
		}
	}
	if s.User != "" {
		if err = client.Auth(smtp.PlainAuth("", s.User, s.Password, s.Host)); err != nil {
			return err
		}
	}
	if err = client.Mail(from.Address); err != nil {
		return err
	}
	if err = client.Rcpt(recipient.Address); err != nil {
		return err
	}
	writer, err := client.Data()
	if err != nil {
		return err
	}
	body := "Вы запросили восстановление доступа к Фениксу.\r\n\r\n" + link + "\r\n\r\nСсылка действует 30 минут и используется один раз. Если вы не запрашивали восстановление, проигнорируйте письмо.\r\n"
	headers := []string{"From: " + from.String(), "To: " + recipient.String(), "Subject: " + mime.BEncoding.Encode("UTF-8", "Восстановление доступа к Фениксу"), "MIME-Version: 1.0", "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: 8bit"}
	if _, err = writer.Write([]byte(strings.Join(headers, "\r\n") + "\r\n\r\n" + body)); err != nil {
		return err
	}
	if err = writer.Close(); err != nil {
		return err
	}
	return client.Quit()
}
