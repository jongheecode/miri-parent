-- 커뮤니티 소개팅 주선 (PRD-v2 3-3): 성인 아이를 키우는 가족끼리. 상대에게는 일러스트 아바타와 성격 한 줄만 보인다
create table match_listing (
    child_id   bigint primary key references child (id) on delete cascade,
    created_at timestamptz not null default now()
);

create table match_request (
    id         bigserial primary key,
    from_child bigint not null references child (id) on delete cascade,
    to_child   bigint not null references child (id) on delete cascade,
    status     text not null default 'PENDING' check (status in ('PENDING', 'ACCEPTED', 'DECLINED')),
    created_at timestamptz not null default now(),
    unique (from_child, to_child)
);

-- 차단은 양쪽 모두 서로 보이지 않게, 신고는 검수용으로 남긴다
create table match_block (
    family_id  bigint not null references family (id) on delete cascade,
    blocked    bigint not null references family (id) on delete cascade,
    reported   boolean not null default false,
    created_at timestamptz not null default now(),
    primary key (family_id, blocked)
);
