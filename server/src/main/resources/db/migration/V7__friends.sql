-- V2 소셜 1단계: 초대 코드로 만난 아는 가족끼리 친구 (기획서 '소셜'). MVP는 가족당 아이 한 명이라 우정은 가족 쌍에 둔다
create table friend_invite (
    code       text primary key,
    family_id  bigint not null references family (id) on delete cascade,
    created_at timestamptz not null default now()
);

create table friendship (
    family_a   bigint not null references family (id) on delete cascade,
    family_b   bigint not null references family (id) on delete cascade,
    bond       int not null default 50 check (bond between 0 and 100),
    created_at timestamptz not null default now(),
    primary key (family_a, family_b),
    check (family_a < family_b)
);

-- 두 집 공동 사건. pick_*는 고른 선택지 번호, auto_*는 24시간이 지나 양육 좌표로 대신 고른 것
create table shared_event (
    id          bigserial primary key,
    event_id    text not null,
    family_a    bigint not null references family (id) on delete cascade,
    family_b    bigint not null references family (id) on delete cascade,
    date        date not null,
    deadline    timestamptz not null,
    pick_a      int,
    pick_b      int,
    auto_a      boolean not null default false,
    auto_b      boolean not null default false,
    resolved_at timestamptz,
    bond_before int,
    bond_after  int
);
create index shared_event_open on shared_event (resolved_at, deadline);
create index shared_event_family on shared_event (family_a, family_b, date desc);
