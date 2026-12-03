-- 기획서 'MVP 명세 > 데이터 모델' + '나이별 장소 해금'의 ChildPlace.
-- 소셜(Cohort 등)·Household·DailyPlan·WorldEvent는 V2에서.

create table users (
    id            bigserial primary key,
    email         text,
    auth_provider text not null,
    auth_subject  text not null,
    created_at    timestamptz not null default now(),
    unique (auth_provider, auth_subject)
);

-- 성향 설문은 축별 점수만 저장한다 (문항별 응답은 계산 후 폐기)
create table trait_profile (
    user_id           bigint primary key references users (id) on delete cascade,
    extraversion      int not null check (extraversion between 0 and 100),
    sensitivity       int not null check (sensitivity between 0 and 100),
    openness          int not null check (openness between 0 and 100),
    conscientiousness int not null check (conscientiousness between 0 and 100),
    agreeableness     int not null check (agreeableness between 0 and 100),
    parenting_w       numeric(4, 2) not null default 0,
    parenting_s       numeric(4, 2) not null default 0
);

create table family (
    id          bigserial primary key,
    mode        text not null check (mode in ('solo', 'couple')),
    invite_code text unique,
    created_at  timestamptz not null default now()
);

create table family_member (
    family_id bigint not null references family (id) on delete cascade,
    user_id   bigint not null references users (id) on delete cascade,
    role      text not null,
    primary key (family_id, user_id)
);

-- temperament: {"born": {...}, "current": {...}, "source": {...}}
create table child (
    id               bigserial primary key,
    family_id        bigint not null references family (id) on delete cascade,
    name             text not null,
    seed             bigint not null,
    born_on          date not null,
    stage            text not null,
    age_years        int not null default 0,
    temperament      jsonb not null,
    avatar           jsonb,
    status           text not null default 'growing',
    last_response_on date not null
);

create table child_state (
    child_id         bigint not null references child (id) on delete cascade,
    date             date not null,
    attachment       double precision not null,
    regulation       double precision not null,
    self_esteem      double precision not null,
    social           double precision not null,
    learning         double precision not null,
    health           double precision not null,
    stress           double precision not null,
    trust            double precision not null,
    grandparent_care boolean not null default false,
    primary key (child_id, date)
);

-- 규칙 데이터(rules/events.json)를 서버 시작 때 이 표로 맞춘다
create table event (
    id        text primary key,
    type      text not null,
    condition jsonb not null,
    script    jsonb not null
);

-- 아이가 그날 보낸 이벤트 (아침 메시지)
create table child_event (
    id       bigserial primary key,
    child_id bigint not null references child (id) on delete cascade,
    event_id text not null references event (id),
    date     date not null,
    status   text not null default 'sent' check (status in ('sent', 'answered')),
    unique (child_id, date)
);

create table interaction (
    id             bigserial primary key,
    child_id       bigint not null references child (id) on delete cascade,
    user_id        bigint not null references users (id),
    child_event_id bigint references child_event (id),
    event_id       text references event (id),
    choice_id      text,
    input_text     text,
    warmth         int not null check (warmth between -2 and 2),
    structure      int not null check (structure between -2 and 2),
    tags           jsonb not null default '[]',
    created_at     timestamptz not null default now()
);

create table memory (
    id         bigserial primary key,
    child_id   bigint not null references child (id) on delete cascade,
    kind       text not null check (kind in ('recent', 'weekly', 'card')),
    content    text not null,
    importance int not null default 0,
    created_at timestamptz not null default now()
);

create table report (
    id        bigserial primary key,
    family_id bigint not null references family (id) on delete cascade,
    period    text not null,
    kind      text not null,
    payload   jsonb not null
);

create table place (
    id      text primary key,
    type    text not null,
    min_age int not null,
    max_age int
);

create table child_place (
    child_id  bigint not null references child (id) on delete cascade,
    place_id  text not null references place (id),
    status    text not null check (status in ('LOCKED', 'AVAILABLE', 'OPEN', 'CLOSED')),
    opened_on date,
    reason    text,
    primary key (child_id, place_id)
);
