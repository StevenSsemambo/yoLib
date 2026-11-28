-- Run after 001_schema.sql
insert into licenses (code,name,url,allow_read,allow_download,allow_redistribute,allow_translate,allow_ai,noncommercial,sharealike,attribution_required,region_dependent,note) values
('CC0','CC0 1.0','https://creativecommons.org/publicdomain/zero/1.0/',true,true,true,true,true,false,false,false,false,'Public-domain dedication'),
('PD','Public domain','https://creativecommons.org/publicdomain/mark/1.0/',true,true,true,true,true,false,false,false,true,'Varies by country: set countries_allowed per asset'),
('CC-BY','CC BY 4.0','https://creativecommons.org/licenses/by/4.0/',true,true,true,true,true,false,false,true,false,null),
('CC-BY-SA','CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/',true,true,true,true,true,false,true,true,false,'Derivatives (translations, summaries) must carry the same licence'),
('CC-BY-NC','CC BY-NC 4.0','https://creativecommons.org/licenses/by-nc/4.0/',true,true,true,true,true,true,false,true,false,'Blocked when the deployment is commercial'),
('CC-BY-NC-SA','CC BY-NC-SA 4.0','https://creativecommons.org/licenses/by-nc-sa/4.0/',true,true,true,true,true,true,true,true,false,'Blocked when the deployment is commercial'),
('CC-BY-ND','CC BY-ND 4.0','https://creativecommons.org/licenses/by-nd/4.0/',true,true,true,false,false,false,false,true,false,'No derivatives: no translation or AI rewriting'),
('LINK','Link-out only',null,true,false,false,false,false,false,false,true,false,'Rights not proven: list and link, never host')
on conflict do nothing;

insert into sources (name,kind,base_url,allowlisted) values
('OpenStax','api','https://openstax.org',false),
('DOAB','oai-pmh','https://www.doabooks.org',false),
('OAPEN','oai-pmh','https://www.oapen.org',false),
('Standard Ebooks','opds','https://standardebooks.org',false),
('Wikibooks','api','https://en.wikibooks.org',false),
('Open Library','dump','https://openlibrary.org',false)
on conflict do nothing;
-- Sources start NOT allowlisted. After you read a source's current terms:
--   update sources set allowlisted = true, terms_checked_at = current_date, terms_url = '...' where name = '...';

insert into categories (slug,name) values
('education','Education'),('technology','Technology'),('science','Science'),('mathematics','Mathematics'),
('business','Business'),('literature','Literature'),('personal-development','Personal development'),
('history','History'),('health','Health'),('arts','Arts'),('law','Law'),('agriculture','Agriculture'),
('languages','Languages'),('philosophy','Philosophy')
on conflict do nothing;
