-- 부모가 짜는 일과표 (PRD-v2 4장). weekdays는 월=1, 화=2, 수=4 … 일=64 비트를 더한 값
create table schedule_block (
    id         bigserial primary key,
    child_id   bigint not null references child (id) on delete cascade,
    weekdays   int not null check (weekdays between 1 and 127),
    start_min  int not null check (start_min between 0 and 1439),
    minutes    int not null check (minutes between 30 and 180),
    activity   text not null,
    created_by bigint references users (id) on delete set null,
    created_at timestamptz not null default now()
);
create index schedule_block_child on schedule_block (child_id);

-- 그날 실제로 일어난 일. 블록·날짜마다 한 번: 커플 중 먼저 정한 사람이 적용된다
create table schedule_run (
    block_id   bigint not null references schedule_block (id) on delete cascade,
    day        date not null,
    sent_by    bigint references users (id) on delete set null,
    first      text not null, -- 처음 반응: WENT | GRUDGING | REFUSED | SKIPPED
    outcome    text not null, -- 최종: 거부 뒤 대응으로 바뀐다
    reply      text,
    replied_by bigint references users (id) on delete set null,
    line       text not null,
    created_at timestamptz not null default now(),
    primary key (block_id, day)
);

-- 10분 전 알림을 보냈는지 (두 번 보내지 않게)
create table schedule_notice (
    block_id bigint not null references schedule_block (id) on delete cascade,
    day      date not null,
    primary key (block_id, day)
);
