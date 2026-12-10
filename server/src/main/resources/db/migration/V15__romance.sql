-- 성인 관계와 다음 판 (PRD-v2 3-3, 3-4). 두 아이가 모두 19살 이상일 때만 생긴다
create table romance (
    id          bigserial primary key,
    child_a     bigint not null references child (id) on delete cascade,
    child_b     bigint not null references child (id) on delete cascade,
    stage       text not null check (stage in ('DATING', 'PROPOSED', 'MARRIED', 'BORN', 'DECLINED')),
    started_on  date not null,
    consent_a   boolean, -- 결혼 허락: child_a 집, null이면 아직
    consent_b   boolean,
    wedding_on  date,
    born_on     date,
    seed        bigint not null, -- 손주 시드 (두 집이 같은 아이를 각자 키운다)
    check (child_a < child_b)
);
create unique index romance_pair on romance (child_a, child_b);

-- 가족 연대기: 다음 판 아이가 어느 두 아이에게서 태어났는지
create table lineage (
    child_id   bigint primary key references child (id) on delete cascade,
    parent_a   bigint references child (id) on delete set null,
    parent_b   bigint references child (id) on delete set null,
    generation int not null
);
