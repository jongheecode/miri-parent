-- 사전·사후 마음 점검 (기획서 '교육 효과는 측정해야 한다'). 4문항 1~5. pre는 설문 때 한 번, post는 18세 엔딩에서
create table efficacy (
    user_id bigint not null references users (id) on delete cascade,
    phase text not null check (phase in ('pre', 'post')),
    answers smallint[] not null,
    created_at timestamptz not null default now(),
    primary key (user_id, phase)
);
