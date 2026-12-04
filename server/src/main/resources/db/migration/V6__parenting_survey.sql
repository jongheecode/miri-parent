-- 양육관 설문 12문항의 평균 W·S (−2~2). 답하기 전에는 비어 있다 (지금까지의 0은 답하지 않은 값)
alter table trait_profile alter column parenting_w drop not null, alter column parenting_w drop default;
alter table trait_profile alter column parenting_s drop not null, alter column parenting_s drop default;
update trait_profile set parenting_w = null, parenting_s = null;
