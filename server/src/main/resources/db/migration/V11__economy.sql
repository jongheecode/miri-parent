-- 앱 캐시(콩)와 가게 (PRD-v2 8-1). 커플은 가족 지갑 하나를 같이 쓴다
create table wallet (
    family_id bigint primary key references family (id) on delete cascade,
    kong      int not null default 0 check (kong >= 0)
);

-- 지갑이 바뀔 때마다 남긴다: 누가, 왜, 얼마. ref가 같으면 두 번 받지 않는다 (미션 보상 중복 방지)
create table ledger (
    id         bigserial primary key,
    family_id  bigint not null references family (id) on delete cascade,
    user_id    bigint references users (id) on delete set null,
    delta      int not null,
    reason     text not null check (reason in ('mission', 'purchase')),
    ref        text not null,
    created_at timestamptz not null default now()
);
create unique index ledger_mission_once on ledger (family_id, ref) where reason = 'mission';

-- 커플 미션에 각자 한 일: 오늘의 질문 답, 한마디, 사진 확인
create table mission_entry (
    family_id  bigint not null references family (id) on delete cascade,
    mission_id text not null,
    day        date not null,
    user_id    bigint not null references users (id) on delete cascade,
    body       text not null,
    created_at timestamptz not null default now(),
    primary key (family_id, mission_id, day, user_id)
);

-- 같이 찍은 사진: 가족에게만 보인다. 올린 사람이 지울 수 있고, 가족이 사라지면 같이 지워진다
create table couple_photo (
    family_id  bigint not null references family (id) on delete cascade,
    day        date not null,
    user_id    bigint not null references users (id) on delete cascade,
    image      text not null,
    created_at timestamptz not null default now(),
    primary key (family_id, day)
);

-- 같이 장 보기: 아이가 조른 것, 부모 대응, 산 것 (결산에 '조를 때 대부분 사 줬어요'로 쓴다)
create table purchase (
    id         bigserial primary key,
    child_id   bigint not null references child (id) on delete cascade,
    user_id    bigint references users (id) on delete set null,
    day        date not null,
    wanted     text not null,
    reply      text not null,
    item_id    text,
    price      int not null default 0,
    created_at timestamptz not null default now()
);
create index purchase_child_day on purchase (child_id, day);
