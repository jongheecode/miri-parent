-- 아이와 부모의 대화 (메모리 1단계 '최근 대화'의 원문). safety는 부모 입력의 안전 분류
create table chat_message (
    id         bigserial primary key,
    child_id   bigint not null references child (id) on delete cascade,
    role       text not null check (role in ('child', 'parent')),
    text       text not null,
    safety     text not null default 'ok',
    created_at timestamptz not null default now()
);
create index chat_message_child on chat_message (child_id, created_at desc);
create index memory_child on memory (child_id, kind, created_at desc);
