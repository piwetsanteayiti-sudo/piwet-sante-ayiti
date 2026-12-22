-- =============================================================================
-- PIWÈT SANTE AYITI — Migration 0011 : formation et biographie du fondateur
-- Réf. : cahier V2.0 § 6.2 (profil du fondateur) ; migrations 0002 et 0005.
--
-- Corrections fournies par l'institution le 22/12/2026 :
--   * formation académique, avec les universités (UADE, UBA, UNAJ) ; la
--     version créole est reprise telle que fournie ;
--   * biographie complète, rédigée en français : son introduction devient la
--     présentation courte (short_bio), le reste la biographie (texte riche,
--     balises permises par sanitize-html : p, ul, li, strong).
--
-- Traductions HT, ES et EN de la biographie et formation ES et EN : PROPOSÉES
-- par l'équipe de développement, à relire par des locuteurs natifs
-- (docs/04-design-ux-ui/traductions-a-fournir.md), corrigeables par
-- PUT /admin/founder/translations/:locale.
--
-- Aucune table ni aucun droit créé. Met à jour les traductions existantes
-- (créées par 0002 et 0005) ; le nom, la fonction et le statut ne changent pas.
-- =============================================================================

update public.founder_translations t
set education = v.education,
    short_bio = v.short_bio,
    biography = v.biography
from (values
  ('fr',
   array['Licence en Gestion des Services de Santé (UADE)',
         'Technicien universitaire en Pratiques cardiologiques (UBA)',
         'Master en Santé publique (UNAJ)'],
   $t$Santé publique, Gestion et Cardiologie : Guivemy-Fédelson SIJUSTE, PDG de Piwèt Sante Ayiti, réunit ces disciplines au service d’une conviction, la santé est un droit universel.$t$,
   $t$<p>Né un 3 janvier à Laraque, 2ème section communale de Marchand-Dessalines (Artibonite, Haïti).</p>
<p>Son parcours scolaire commence à l’Institution mixte presbytérale claire lumière de Dessalines (IPCLD), où il suit le préscolaire et le fondamental. Il passe ensuite par l’École nationale de Haute-Feuille pour le troisième cycle, puis achève ses études secondaires au Lycée du Bicentenaire de Saint-Marc.</p>
<p>C’est à Buenos Aires (Argentine) qu’il construit son socle universitaire : une licence en gestion des services de santé à Universidad Argentina de la Empresa (UADE), un diplôme universitaire en pratiques cardiologiques à Universidad de Buenos Aires (UBA) et un master en santé publique (en cours), à Universidad Nacional Arturo Jauretche (UNAJ).</p>
<p>Ses formations complémentaires s’organisent autour de trois axes :</p>
<ul>
<li><strong>Clinique et innovation</strong> : cardiologie de l’exercice (Société Argentine de cardiologie, SAC) et santé numérique (Intramed) ;</li>
<li><strong>Santé publique et gestion</strong> : risques, catastrophes et urgences sanitaires ; ressources sanitaires et promotion de la santé (Organisation Panaméricaine de la Santé, OPS) ; gestion de projets et transformation numérique (Santander Academy) ;</li>
<li><strong>Communication</strong> : communication scientifique en sciences de la santé (OPS) et spécialisation en communication politique (Instituto de Formación Política y Gestión Pública, IFPyGP).</li>
</ul>
<p>Sa priorité est l’équité en santé et l’accès universel aux services, d’abord pour les plus vulnérables. Pour y parvenir, il s’intéresse à trois leviers : les politiques publiques et les déterminants sociaux ; la gouvernance et la gestion des services ; la prévention, l’éducation sanitaire et la transformation numérique.</p>
<p>À la tête de Piwèt Sante Ayiti, il entend contribuer à bâtir un système de santé haïtien équitable, efficace et durable, fondé sur la prévention et la promotion de la santé.</p>
<p>Par ses activités institutionnelles et professionnelles, il veut nourrir le débat sur la santé publique et le développement social en Haïti.</p>$t$),

  ('ht',
   array['Lisansye nan Jesyon Sèvis Sante (UADE)',
         'Teknisyen Inivèsitè nan Pratik Kadyolojik (UBA)',
         'Masteran nan Sante Piblik (UNAJ)'],
   $t$Sante piblik, Jesyon ak Kadyoloji : Guivemy-Fédelson SIJUSTE, PDG Piwèt Sante Ayiti, mete disiplin sa yo ansanm pou sèvi yon konviksyon : sante se yon dwa inivèsèl.$t$,
   $t$<p>Li fèt yon 3 janvye nan Laraque, 2yèm seksyon kominal Marchand-Dessalines (Latibonit, Ayiti).</p>
<p>Li kòmanse lekòl nan Institution mixte presbytérale claire lumière de Dessalines (IPCLD), kote li fè preskolè ak fondamantal. Apre sa, li pase nan École nationale de Haute-Feuille pou twazyèm sik la, epi li fini etid segondè li nan Lycée du Bicentenaire de Saint-Marc.</p>
<p>Se nan Buenos Aires (Ajantin) li bati baz inivèsitè li : yon lisans nan jesyon sèvis sante nan Universidad Argentina de la Empresa (UADE), yon diplòm inivèsitè nan pratik kadyolojik nan Universidad de Buenos Aires (UBA) ak yon masteran nan sante piblik (an kou) nan Universidad Nacional Arturo Jauretche (UNAJ).</p>
<p>Fòmasyon konplemantè li yo òganize sou twa aks :</p>
<ul>
<li><strong>Klinik ak inovasyon</strong> : kadyoloji egzèsis (Sosyete Ajantin Kadyoloji, SAC) ak sante nimerik (Intramed) ;</li>
<li><strong>Sante piblik ak jesyon</strong> : risk, katastwòf ak ijans sanitè ; resous sanitè ak pwomosyon sante (Òganizasyon Panameriken Sante, OPS) ; jesyon pwojè ak transfòmasyon nimerik (Santander Academy) ;</li>
<li><strong>Kominikasyon</strong> : kominikasyon syantifik nan syans sante (OPS) ak espesyalizasyon nan kominikasyon politik (Instituto de Formación Política y Gestión Pública, IFPyGP).</li>
</ul>
<p>Priyorite li se ekite nan sante ak aksè inivèsèl a sèvis yo, anpremye pou moun ki pi vilnerab yo. Pou rive la, li enterese nan twa levye : politik piblik ak detèminan sosyal yo ; gouvènans ak jesyon sèvis yo ; prevansyon, edikasyon sanitè ak transfòmasyon nimerik.</p>
<p>Kòm chèf Piwèt Sante Ayiti, li vle kontribye pou bati yon sistèm sante ayisyen ki ekitab, efikas e dirab, ki chita sou prevansyon ak pwomosyon sante.</p>
<p>Atravè aktivite enstitisyonèl ak pwofesyonèl li yo, li vle nouri deba sou sante piblik ak devlopman sosyal ann Ayiti.</p>$t$),

  ('es',
   array['Licenciatura en Gestión de Servicios de Salud (UADE)',
         'Técnico universitario en Prácticas cardiológicas (UBA)',
         'Maestría en Salud Pública (UNAJ)'],
   $t$Salud pública, Gestión y Cardiología: Guivemy-Fédelson SIJUSTE, director general de Piwèt Sante Ayiti, reúne estas disciplinas al servicio de una convicción: la salud es un derecho universal.$t$,
   $t$<p>Nació un 3 de enero en Laraque, 2.ª sección comunal de Marchand-Dessalines (Artibonite, Haití).</p>
<p>Su trayectoria escolar comienza en la Institution mixte presbytérale claire lumière de Dessalines (IPCLD), donde cursa el preescolar y la educación básica. Luego pasa por la École nationale de Haute-Feuille para el tercer ciclo y termina sus estudios secundarios en el Lycée du Bicentenaire de Saint-Marc.</p>
<p>Es en Buenos Aires (Argentina) donde construye su base universitaria: una licenciatura en gestión de servicios de salud en la Universidad Argentina de la Empresa (UADE), una tecnicatura universitaria en prácticas cardiológicas en la Universidad de Buenos Aires (UBA) y una maestría en salud pública (en curso) en la Universidad Nacional Arturo Jauretche (UNAJ).</p>
<p>Su formación complementaria se organiza en torno a tres ejes:</p>
<ul>
<li><strong>Clínica e innovación</strong>: cardiología del ejercicio (Sociedad Argentina de Cardiología, SAC) y salud digital (Intramed);</li>
<li><strong>Salud pública y gestión</strong>: riesgos, desastres y emergencias sanitarias; recursos sanitarios y promoción de la salud (Organización Panamericana de la Salud, OPS); gestión de proyectos y transformación digital (Santander Academy);</li>
<li><strong>Comunicación</strong>: comunicación científica en ciencias de la salud (OPS) y especialización en comunicación política (Instituto de Formación Política y Gestión Pública, IFPyGP).</li>
</ul>
<p>Su prioridad es la equidad en salud y el acceso universal a los servicios, en primer lugar para los más vulnerables. Para lograrlo, se interesa por tres palancas: las políticas públicas y los determinantes sociales; la gobernanza y la gestión de los servicios; la prevención, la educación sanitaria y la transformación digital.</p>
<p>Al frente de Piwèt Sante Ayiti, busca contribuir a construir un sistema de salud haitiano equitativo, eficaz y sostenible, basado en la prevención y la promoción de la salud.</p>
<p>A través de sus actividades institucionales y profesionales, quiere alimentar el debate sobre la salud pública y el desarrollo social en Haití.</p>$t$),

  ('en',
   array['Bachelor''s degree in Health Services Management (UADE)',
         'University technician in Cardiology Practice (UBA)',
         'Master of Public Health (UNAJ)'],
   $t$Public health, management and cardiology: Guivemy-Fédelson SIJUSTE, CEO of Piwèt Sante Ayiti, brings these disciplines together in the service of one conviction: health is a universal right.$t$,
   $t$<p>Born on 3 January in Laraque, 2nd communal section of Marchand-Dessalines (Artibonite, Haiti).</p>
<p>His schooling began at the Institution mixte presbytérale claire lumière de Dessalines (IPCLD), where he completed preschool and primary education. He then attended the École nationale de Haute-Feuille for lower secondary school and completed his secondary education at the Lycée du Bicentenaire de Saint-Marc.</p>
<p>It was in Buenos Aires (Argentina) that he built his academic foundation: a bachelor’s degree in health services management at the Universidad Argentina de la Empresa (UADE), a university diploma in cardiology practice at the Universidad de Buenos Aires (UBA) and a master’s degree in public health (in progress) at the Universidad Nacional Arturo Jauretche (UNAJ).</p>
<p>His further training is organised around three areas:</p>
<ul>
<li><strong>Clinical practice and innovation</strong>: exercise cardiology (Argentine Society of Cardiology, SAC) and digital health (Intramed);</li>
<li><strong>Public health and management</strong>: health risks, disasters and emergencies; health resources and health promotion (Pan American Health Organization, PAHO); project management and digital transformation (Santander Academy);</li>
<li><strong>Communication</strong>: scientific communication in the health sciences (PAHO) and a specialisation in political communication (Instituto de Formación Política y Gestión Pública, IFPyGP).</li>
</ul>
<p>His priority is health equity and universal access to services, first and foremost for the most vulnerable. To achieve this, he focuses on three levers: public policy and the social determinants of health; the governance and management of services; and prevention, health education and digital transformation.</p>
<p>As head of Piwèt Sante Ayiti, he aims to help build a fair, effective and sustainable Haitian health system grounded in prevention and health promotion.</p>
<p>Through his institutional and professional activities, he seeks to contribute to the debate on public health and social development in Haiti.</p>$t$)
) as v (locale, education, short_bio, biography)
where t.locale = v.locale
  and t.founder_id = (select f.id from public.founder_profile f where f.singleton = true);
