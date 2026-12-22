-- =============================================================================
-- PIWÈT SANTE AYITI — Migration 0004 : traductions HT, ES et EN des contenus
-- publiés (modules M0, M1, M2)
--
-- Décision du 21/12/2026 : l'équipe de développement propose les
-- traductions HT, ES et EN des contenus PUBLIÉS, en attendant les versions
-- validées par l'institution (cahier § 22). Ce sont des PROPOSITIONS, à
-- relire par des locuteurs natifs (liste : docs/04-design-ux-ui/
-- traductions-a-fournir.md) ; l'administration pourra les remplacer
-- (PUT /admin/…/translations/:locale).
--
-- Portée : libellés du menu, pages accueil, a-propos, histoire, mission et
-- vision, 7 valeurs, 9 domaines d'expertise, 8 services. Les brouillons
-- (nature, gouvernance, fondateur) ne sont pas traduits : leur français doit
-- d'abord être validé.
--
-- Aucune table ni aucun droit créé : la RLS et les politiques de 0001 à 0003
-- s'appliquent. « on conflict do nothing » : une traduction déjà saisie
-- (ex. les quatre libellés HT de 0001) n'est jamais écrasée.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Menu (navigation_translations, 0001)
-- -----------------------------------------------------------------------------
insert into public.navigation_translations (item_id, locale, label)
select n.id, v.locale, v.label
from (values
  ('/',             'ht', 'Akèy'),
  ('/a-propos',     'ht', 'Konsènan nou'),
  ('/expertise',    'ht', 'Domèn ekspètiz'),
  ('/services',     'ht', 'Sèvis nou yo'),
  ('/actualites',   'ht', 'Nouvèl'),
  ('/fondateur',    'ht', 'Pwofil fondatè a'),
  ('/',             'es', 'Inicio'),
  ('/a-propos',     'es', 'Sobre nosotros'),
  ('/expertise',    'es', 'Áreas de especialización'),
  ('/services',     'es', 'Nuestros servicios'),
  ('/recherche',    'es', 'Investigación'),
  ('/publications', 'es', 'Publicaciones'),
  ('/partenariats', 'es', 'Alianzas'),
  ('/actualites',   'es', 'Noticias'),
  ('/contact',      'es', 'Contacto'),
  ('/fondateur',    'es', 'Perfil del fundador'),
  ('/',             'en', 'Home'),
  ('/a-propos',     'en', 'About us'),
  ('/expertise',    'en', 'Areas of expertise'),
  ('/services',     'en', 'Our services'),
  ('/recherche',    'en', 'Research'),
  ('/publications', 'en', 'Publications'),
  ('/partenariats', 'en', 'Partnerships'),
  ('/actualites',   'en', 'News'),
  ('/contact',      'en', 'Contact'),
  ('/fondateur',    'en', 'Founder''s profile')
) as v (route, locale, label)
join public.navigation_items n on n.route = v.route
on conflict (item_id, locale) do nothing;

-- -----------------------------------------------------------------------------
-- 2. Pages publiées (page_translations, 0002)
-- -----------------------------------------------------------------------------
insert into public.page_translations (page_id, locale, title, summary, body)
select p.id, v.locale, v.title, v.summary, v.body
from (values
  -- Accueil (hero)
  ('accueil', 'ht', 'Konesans pou transfòme sante.',
   'Nou mete ekspètiz, rechèch ak inovasyon nan sèvis ranfòsman sistèm sante ayisyen an.', null),
  ('accueil', 'es', 'El conocimiento para transformar la salud.',
   'Ponemos la experiencia, la investigación y la innovación al servicio del fortalecimiento del sistema de salud haitiano.', null),
  ('accueil', 'en', 'Knowledge to transform health.',
   'We put expertise, research and innovation at the service of strengthening the Haitian health system.', null),
  -- À propos (introduction)
  ('a-propos', 'ht', 'Konsènan nou',
   'Dekouvri Piwèt Sante Ayiti : istwa nou, misyon nou, vizyon nou, valè nou yo ak angajman nou pou ranfòse sistèm sante a ann Ayiti.', null),
  ('a-propos', 'es', 'Sobre nosotros',
   'Descubra Piwèt Sante Ayiti, nuestra historia, nuestra misión, nuestra visión, nuestros valores y nuestro compromiso con el fortalecimiento del sistema de salud en Haití.', null),
  ('a-propos', 'en', 'About us',
   'Discover Piwèt Sante Ayiti: our history, mission, vision and values, and our commitment to strengthening the health system in Haiti.', null),
  -- Histoire
  ('histoire', 'ht', 'Istwa nou', null,
   'Piwèt Sante Ayiti fèt paske nou te vle kontribye, gras a ekspètiz, rechèch ak inovasyon, pou yon sistèm sante ayisyen ki pi rezistan, ki pi ekitab e ki santre sou bezwen popilasyon an.'),
  ('histoire', 'es', 'Nuestra historia', null,
   'Piwèt Sante Ayiti nació de la voluntad de contribuir, mediante la experiencia, la investigación y la innovación, a un sistema de salud haitiano más resiliente, equitativo y centrado en las necesidades de la población.'),
  ('histoire', 'en', 'Our history', null,
   'Piwèt Sante Ayiti was born from the desire to contribute, through expertise, research and innovation, to a Haitian health system that is more resilient, equitable and centered on the needs of the population.'),
  -- Mission
  ('mission', 'ht', 'Misyon nou', null,
   'Kontribye nan ranfòsman sistèm sante ayisyen an atravè konsiltasyon, rechèch, fòmasyon, inovasyon ak jesyon sanitè, pandan n ap ankouraje aksè ekitab a sèvis sante ki gen bon kalite.'),
  ('mission', 'es', 'Nuestra misión', null,
   'Contribuir al fortalecimiento del sistema de salud haitiano mediante la consultoría, la investigación, la formación, la innovación y la gestión sanitaria, promoviendo el acceso equitativo a servicios de salud de calidad.'),
  ('mission', 'en', 'Our mission', null,
   'To help strengthen the Haitian health system through consulting, research, training, innovation and health management, while promoting equitable access to quality health services.'),
  -- Vision
  ('vision', 'ht', 'Vizyon nou', null,
   'Vin yon òganizasyon referans ann Ayiti ak nan Karayib la nan domèn analiz, rechèch, konsèy ak inovasyon nan sante piblik.'),
  ('vision', 'es', 'Nuestra visión', null,
   'Convertirnos en una organización de referencia en Haití y en el Caribe en materia de análisis, investigación, asesoría e innovación en salud pública.'),
  ('vision', 'en', 'Our vision', null,
   'To become a leading organization in Haiti and the Caribbean in public health analysis, research, advisory services and innovation.')
) as v (slug, locale, title, summary, body)
join public.pages p on p.slug = v.slug
on conflict (page_id, locale) do nothing;

-- -----------------------------------------------------------------------------
-- 3. Valeurs (value_translations, 0002)
-- -----------------------------------------------------------------------------
insert into public.value_translations (value_id, locale, label)
select iv.id, t.locale, t.label
from (values
  ('equite-en-sante',           'ht', 'Ekite nan sante'),
  ('engagement-social',         'ht', 'Angajman sosyal'),
  ('transparence-redevabilite', 'ht', 'Transparans ak responsabilite'),
  ('ethique-professionnelle',   'ht', 'Etik pwofesyonèl'),
  ('innovation-responsable',    'ht', 'Inovasyon responsab'),
  ('qualite-amelioration',      'ht', 'Kalite ak amelyorasyon kontinyèl'),
  ('droits-humains',            'ht', 'Respè dwa moun'),
  ('equite-en-sante',           'es', 'Equidad en salud'),
  ('engagement-social',         'es', 'Compromiso social'),
  ('transparence-redevabilite', 'es', 'Transparencia y rendición de cuentas'),
  ('ethique-professionnelle',   'es', 'Ética profesional'),
  ('innovation-responsable',    'es', 'Innovación responsable'),
  ('qualite-amelioration',      'es', 'Calidad y mejora continua'),
  ('droits-humains',            'es', 'Respeto de los derechos humanos'),
  ('equite-en-sante',           'en', 'Health equity'),
  ('engagement-social',         'en', 'Social commitment'),
  ('transparence-redevabilite', 'en', 'Transparency and accountability'),
  ('ethique-professionnelle',   'en', 'Professional ethics'),
  ('innovation-responsable',    'en', 'Responsible innovation'),
  ('qualite-amelioration',      'en', 'Quality and continuous improvement'),
  ('droits-humains',            'en', 'Respect for human rights')
) as t (code, locale, label)
join public.institution_values iv on iv.code = t.code
on conflict (value_id, locale) do nothing;

-- -----------------------------------------------------------------------------
-- 4. Domaines d'expertise (expertise_translations, 0003)
-- -----------------------------------------------------------------------------
insert into public.expertise_translations (domain_id, locale, name, short_description)
select d.id, v.locale, v.name, v.short_description
from (values
  ('sante-publique', 'ht', 'Sante piblik',
   'Pwomosyon sante, prevansyon maladi, epidemyoloji ak analiz detèminan sosyal sante a.'),
  ('sante-publique', 'es', 'Salud pública',
   'Promoción de la salud, prevención de enfermedades, epidemiología y análisis de los determinantes sociales de la salud.'),
  ('sante-publique', 'en', 'Public health',
   'Health promotion, disease prevention, epidemiology and analysis of the social determinants of health.'),

  ('politique-sanitaire', 'ht', 'Politik sanitè',
   'Analiz, fòmilasyon, planifikasyon ak evalyasyon politik piblik sante yo.'),
  ('politique-sanitaire', 'es', 'Política sanitaria',
   'Análisis, formulación, planificación y evaluación de las políticas públicas de salud.'),
  ('politique-sanitaire', 'en', 'Health policy',
   'Analysis, formulation, planning and evaluation of public health policies.'),

  ('economie-de-la-sante', 'ht', 'Ekonomi sante',
   'Finansman sante, analiz depans, alokasyon resous, efikasite ak dirabilite sistèm nan.'),
  ('economie-de-la-sante', 'es', 'Economía de la salud',
   'Financiamiento de la salud, análisis de costos, asignación de recursos, eficiencia y sostenibilidad del sistema.'),
  ('economie-de-la-sante', 'en', 'Health economics',
   'Health financing, cost analysis, resource allocation, efficiency and sustainability of the system.'),

  ('gestion-de-la-qualite', 'ht', 'Jesyon kalite',
   'Evalyasyon, asirans ak amelyorasyon kontinyèl kalite sèvis sante yo, ansanm ak sekirite pasyan yo.'),
  ('gestion-de-la-qualite', 'es', 'Gestión de la calidad',
   'Evaluación, aseguramiento y mejora continua de la calidad de los servicios de salud, incluida la seguridad de los pacientes.'),
  ('gestion-de-la-qualite', 'en', 'Quality management',
   'Evaluation, assurance and continuous improvement of the quality of health services, including patient safety.'),

  ('audit-medical', 'ht', 'Odit medikal',
   'Evalyasyon pratik medikal yo, pwosesis swen yo, respè nòm yo ak kalite swen pasyan yo resevwa.'),
  ('audit-medical', 'es', 'Auditoría médica',
   'Evaluación de las prácticas médicas, los procesos de atención, el cumplimiento de las normas y la calidad de la atención.'),
  ('audit-medical', 'en', 'Medical audit',
   'Evaluation of medical practices, care processes, compliance with standards and the quality of patient care.'),

  ('gestion-des-services-de-sante', 'ht', 'Jesyon sèvis sante',
   'Planifikasyon, òganizasyon, administrasyon ak evalyasyon enstitisyon ak rezo swen yo.'),
  ('gestion-des-services-de-sante', 'es', 'Gestión de servicios de salud',
   'Planificación, organización, administración y evaluación de los establecimientos y las redes de atención.'),
  ('gestion-des-services-de-sante', 'en', 'Health services management',
   'Planning, organization, administration and evaluation of health facilities and care networks.'),

  ('communication-sanitaire', 'ht', 'Kominikasyon sanitè',
   'Kominikasyon nan sante, edikasyon sanitè, kanpay prevansyon ak estrateji pou enfòme popilasyon an.'),
  ('communication-sanitaire', 'es', 'Comunicación sanitaria',
   'Comunicación en salud, educación sanitaria, campañas de prevención y estrategias de información a la población.'),
  ('communication-sanitaire', 'en', 'Health communication',
   'Health communication, health education, prevention campaigns and public information strategies.'),

  ('sante-numerique', 'ht', 'Sante nimerik',
   'Transfòmasyon nimerik, telemedsin, solisyon teknolojik, entèwoperabilite ak inovasyon nan sistèm sante a.'),
  ('sante-numerique', 'es', 'Salud digital',
   'Transformación digital, telemedicina, soluciones tecnológicas, interoperabilidad e innovación en el sistema de salud.'),
  ('sante-numerique', 'en', 'Digital health',
   'Digital transformation, telemedicine, technology solutions, interoperability and innovation in the health system.'),

  ('recherche-scientifique', 'ht', 'Rechèch syantifik',
   'Rechèch nan sante piblik, epidemyoloji, syans sosyal ak evalyasyon pwogram pou pwodui done ki baze sou prèv epi gide desizyon yo.'),
  ('recherche-scientifique', 'es', 'Investigación científica',
   'Investigación en salud pública, epidemiología, ciencias sociales y evaluación de programas para generar evidencia y orientar la toma de decisiones.'),
  ('recherche-scientifique', 'en', 'Scientific research',
   'Research in public health, epidemiology, social sciences and program evaluation to generate evidence and inform decision-making.')
) as v (slug, locale, name, short_description)
join public.expertise_domains d on d.slug = v.slug
on conflict (domain_id, locale) do nothing;

-- -----------------------------------------------------------------------------
-- 5. Services (service_translations, 0003)
-- -----------------------------------------------------------------------------
insert into public.service_translations (service_id, locale, title, short_description)
select s.id, v.locale, v.title, v.short_description
from (values
  ('conseil-et-consultation-technique', 'ht', 'Konsèy ak konsiltasyon teknik',
   'Konsèy ak ekspètiz teknik nan domèn ki gen rapò ak sante.'),
  ('conseil-et-consultation-technique', 'es', 'Asesoría y consultoría técnica',
   'Asesoramiento y experiencia técnica en los ámbitos relacionados con la salud.'),
  ('conseil-et-consultation-technique', 'en', 'Technical advisory and consulting',
   'Advice and technical expertise in health-related fields.'),

  ('recherche-et-etudes-scientifiques', 'ht', 'Rechèch ak etid syantifik',
   'Reyalize oswa akonpaye etid, analiz ak travay rechèch.'),
  ('recherche-et-etudes-scientifiques', 'es', 'Investigación y estudios científicos',
   'Realización o acompañamiento de estudios, análisis y trabajos de investigación.'),
  ('recherche-et-etudes-scientifiques', 'en', 'Research and scientific studies',
   'Conducting or supporting studies, analyses and research work.'),

  ('formation-et-renforcement-des-capacites', 'ht', 'Fòmasyon ak ranfòsman kapasite',
   'Devlopman konesans ak konpetans pwofesyonèl yo ak òganizasyon yo.'),
  ('formation-et-renforcement-des-capacites', 'es', 'Formación y fortalecimiento de capacidades',
   'Desarrollo de los conocimientos y las competencias de los profesionales y las organizaciones.'),
  ('formation-et-renforcement-des-capacites', 'en', 'Training and capacity building',
   'Developing the knowledge and skills of professionals and organizations.'),

  ('assistance-technique-institutionnelle', 'ht', 'Asistans teknik enstitisyonèl',
   'Akonpaye enstitisyon yo nan demach ak aktivite yo ki gen rapò ak sante.'),
  ('assistance-technique-institutionnelle', 'es', 'Asistencia técnica institucional',
   'Acompañamiento a las instituciones en sus gestiones y actividades relacionadas con la salud.'),
  ('assistance-technique-institutionnelle', 'en', 'Institutional technical assistance',
   'Supporting institutions in their health-related processes and activities.'),

  ('evaluation-des-programmes-et-projets-de-sante', 'ht', 'Evalyasyon pwogram ak pwojè sante',
   'Apresyasyon rezilta yo, fason entèvansyon yo aplike ak pèfòmans yo.'),
  ('evaluation-des-programmes-et-projets-de-sante', 'es', 'Evaluación de programas y proyectos de salud',
   'Valoración de los resultados, la implementación y el desempeño de las intervenciones.'),
  ('evaluation-des-programmes-et-projets-de-sante', 'en', 'Evaluation of health programs and projects',
   'Assessing the results, implementation and performance of interventions.'),

  ('planification-et-analyse-strategique', 'ht', 'Planifikasyon ak analiz estratejik',
   'Sipò pou planifikasyon, analiz ak oryantasyon aksyon ak politik yo.'),
  ('planification-et-analyse-strategique', 'es', 'Planificación y análisis estratégico',
   'Apoyo a la planificación, el análisis y la orientación de las acciones y políticas.'),
  ('planification-et-analyse-strategique', 'en', 'Strategic planning and analysis',
   'Support for the planning, analysis and direction of actions and policies.'),

  ('gestion-de-la-qualite-et-audit', 'ht', 'Jesyon kalite ak odit',
   'Evalyasyon, asirans kalite ak odit sèvis ak pratik yo.'),
  ('gestion-de-la-qualite-et-audit', 'es', 'Gestión de la calidad y auditoría',
   'Evaluación, aseguramiento de la calidad y auditoría de los servicios y las prácticas.'),
  ('gestion-de-la-qualite-et-audit', 'en', 'Quality management and audit',
   'Evaluation, quality assurance and audit of services and practices.'),

  ('innovation-et-developpement-sanitaire', 'ht', 'Inovasyon ak devlopman sanitè',
   'Eksplorasyon ak akonpayman nouvo solisyon pou devlopman sistèm sante a.'),
  ('innovation-et-developpement-sanitaire', 'es', 'Innovación y desarrollo sanitario',
   'Exploración y acompañamiento de nuevas soluciones para el desarrollo del sistema de salud.'),
  ('innovation-et-developpement-sanitaire', 'en', 'Health innovation and development',
   'Exploring and supporting new solutions for the development of the health system.')
) as v (slug, locale, title, short_description)
join public.services s on s.slug = v.slug
on conflict (service_id, locale) do nothing;
