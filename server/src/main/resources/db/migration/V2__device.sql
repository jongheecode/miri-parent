-- 푸시 알림 대상 기기 (Expo push token)
create table device (
    token      text primary key,
    user_id    bigint not null references users (id) on delete cascade,
    created_at timestamptz not null default now()
);
