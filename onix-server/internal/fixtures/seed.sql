INSERT INTO users(id,role,email,password_hash,name)
VALUES(md5('coursework-admin')::uuid,'admin','coursework-admin@example.invalid','!login-disabled!','Учебный администратор');

INSERT INTO users(id,role,email,password_hash,name,about,balance,age,gender)
SELECT md5('coursework-client-'||sequence)::uuid,'client','client-'||sequence||'@example.invalid','!login-disabled!',
'Учебный клиент '||sequence,'Синтетическая запись для курсовой работы',85000,20+sequence%50,'other'
FROM generate_series(1,1000) sequence;

INSERT INTO users(id,role,email,password_hash,name,about,age,gender)
SELECT md5('coursework-operator-'||sequence)::uuid,'operator','operator-'||sequence||'@example.invalid','!login-disabled!',
'Учебный специалист '||sequence,'Помогаю преодолевать тревогу и выстраивать отношения. Учебная анкета.',25+sequence%40,'other'
FROM generate_series(1,1000) sequence;

INSERT INTO operator_profiles(user_id,category,education,experience_years,price_per_minute,rating,reviews_count,earned,
verification_status,verification_submitted_at,verification_reviewed_at,accepts_calls,accepts_chat,price_per_message)
SELECT md5('coursework-operator-'||sequence)::uuid,
(ARRAY['psychology','coaching','law','repair','electrics','plumbing'])[1+sequence%6],
'Учебная запись об образовании',1+sequence%20,10000,1+sequence%5,1,12000,'approved',now()-interval '31 days',
now()-interval '30 days',true,true,5000 FROM generate_series(1,1000) sequence;

INSERT INTO calls(id,channel,client_id,operator_id,kind,status,price_per_minute,billed_seconds,total,operator_share,
created_at,started_at,ended_at,end_reason,fee_percent)
SELECT md5('coursework-call-'||sequence)::uuid,'coursework-channel-'||sequence,
md5('coursework-client-'||sequence)::uuid,md5('coursework-operator-'||sequence)::uuid,
CASE WHEN sequence%3=0 THEN 'video' ELSE 'audio' END,'ended',10000,60,10000,8000,
now()-(1+sequence%29)*interval '1 day',now()-(1+sequence%29)*interval '1 day'+interval '5 seconds',
now()-(1+sequence%29)*interval '1 day'+interval '65 seconds','hangup',20 FROM generate_series(1,1000) sequence;

INSERT INTO reviews(call_id,operator_id,client_id,rating,comment)
SELECT md5('coursework-call-'||sequence)::uuid,md5('coursework-operator-'||sequence)::uuid,
md5('coursework-client-'||sequence)::uuid,1+sequence%5,'Учебный отзыв о консультации' FROM generate_series(1,1000) sequence;

INSERT INTO favorites(client_id,operator_id)
SELECT md5('coursework-client-'||sequence)::uuid,md5('coursework-operator-'||sequence)::uuid FROM generate_series(1,1000) sequence;

INSERT INTO call_events(call_id,source,type,details)
SELECT md5('coursework-call-'||sequence)::uuid,'server','call.ended','{"fixture":true}'::jsonb FROM generate_series(1,1000) sequence;

INSERT INTO chats(id,client_id,operator_id,price_per_message,fee_percent,total,operator_share,created_at)
SELECT md5('coursework-chat-'||sequence)::uuid,md5('coursework-client-'||sequence)::uuid,
md5('coursework-operator-'||sequence)::uuid,5000,20,5000,4000,now()-(1+sequence%29)*interval '1 day'
FROM generate_series(1,1000) sequence;

INSERT INTO chat_messages(id,chat_id,sender_id,request_key,body,characters,units,cost,created_at)
SELECT md5('coursework-message-'||sequence)::uuid,md5('coursework-chat-'||sequence)::uuid,
md5('coursework-client-'||sequence)::uuid,md5('coursework-message-key-'||sequence)::uuid,
'Учебное обращение: помогите составить план дальнейших действий и разобраться в ситуации.',
char_length('Учебное обращение: помогите составить план дальнейших действий и разобраться в ситуации.'),1,5000,
now()-(1+sequence%29)*interval '1 day' FROM generate_series(1,1000) sequence;

INSERT INTO transactions(user_id,type,amount,title,created_at)
SELECT md5('coursework-client-'||sequence)::uuid,'topup',100000,'Учебное пополнение',now()-interval '31 days'
FROM generate_series(1,1000) sequence;
INSERT INTO transactions(user_id,type,amount,title,call_id,created_at)
SELECT client_id,'call',-total,'Учебная оплата звонка',id,ended_at FROM calls;
INSERT INTO transactions(user_id,type,amount,title,chat_message_id,created_at)
SELECT sender_id,'chat',-cost,'Учебная оплата сообщения',id,created_at FROM chat_messages;

INSERT INTO reports(call_id,reporter_id,reported_id,reason,comment)
SELECT md5('coursework-call-'||sequence)::uuid,md5('coursework-client-'||sequence)::uuid,
md5('coursework-operator-'||sequence)::uuid,'technical','Учебная жалоба для проверки очереди модерации'
FROM generate_series(1,1000) sequence;

INSERT INTO audit_log(actor_id,action,target_id,details)
SELECT md5('coursework-admin')::uuid,'verification.approved',md5('coursework-operator-'||sequence)::uuid,
'{"fixture":true}'::jsonb FROM generate_series(1,1000) sequence;

INSERT INTO devices(token,user_id,platform)
SELECT 'coursework-not-a-real-token-'||sequence,md5('coursework-client-'||sequence)::uuid,'android'
FROM generate_series(1,1000) sequence;

INSERT INTO verification_documents(user_id,filename,storage_name,mime,size)
SELECT md5('coursework-operator-'||sequence)::uuid,'учебный-документ.pdf','coursework-document-'||sequence||'.pdf','application/pdf',1024
FROM generate_series(1,1000) sequence;

INSERT INTO payout_requests(operator_id,request_key,amount,phone,bank,recipient)
SELECT md5('coursework-operator-'||sequence)::uuid,md5('coursework-payout-'||sequence)::uuid,10000,
'+70000000000','Учебный банк','Учебный специалист '||sequence FROM generate_series(1,1000) sequence;

INSERT INTO support_tickets(id,user_id,subject,kind,status,created_at)
SELECT md5('coursework-ticket-'||sequence)::uuid,md5('coursework-client-'||sequence)::uuid,'Учебное обращение '||sequence,
(ARRAY['general','billing','technical'])[1+sequence%3],(ARRAY['open','waiting_user','closed'])[1+sequence%3],
now()-(1+sequence%29)*interval '1 day' FROM generate_series(1,1000) sequence;

INSERT INTO support_messages(ticket_id,sender_id,body)
SELECT md5('coursework-ticket-'||sequence)::uuid,md5('coursework-client-'||sequence)::uuid,
'Учебное сообщение в поддержку. Прошу проверить статус обращения.' FROM generate_series(1,1000) sequence;

INSERT INTO password_resets(token_hash,user_id,expires_at,consumed_at)
SELECT md5('coursework-reset-'||sequence),md5('coursework-client-'||sequence)::uuid,
now()-interval '2 days',now()-interval '3 days' FROM generate_series(1,1000) sequence;

INSERT INTO service_settings(key,value) VALUES('call_fee_percent',20),('chat_fee_percent',20);

TRUNCATE lessons;
INSERT INTO lessons(id,title,author,category,duration_min,video_url,cover_from,cover_to,description,position)
SELECT 'coursework-lesson-'||sequence,'Учебный материал '||sequence,'Учебный автор','psychology',5+sequence%25,
'https://example.invalid/coursework/'||sequence||'.mp4','#866352','#F3EFE9','Синтетическая запись каталога для тестирования',sequence
FROM generate_series(1,1000) sequence;
