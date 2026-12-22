// Espace public en trois langues : français (référence), arabe et anglais. t() renvoie le texte français
// tel quel quand aucune traduction n'existe, donc un écran non traduit reste lisible.
// Pour tout nouveau texte public : ajouter l'entrée dans AR et dans EN.
import {UI} from './i18n-ui.js';

export const AR = {
  'Homme du match': 'رجل المباراة',
  'Tableau complet': 'الجدول الكامل', 'Top 5 par catégorie': 'أفضل 5 في كل فئة', 'Pour les clubs et les staffs': 'للأندية والإطارات الفنية', 'Tous les matchs': 'كل المباريات', 'À venir': 'قادمة', 'Centre des statistiques': 'مركز الإحصائيات', 'Catégories phares': 'أبرز الفئات', 'Toutes les catégories': 'كل الفئات', 'Revenir aux 3 catégories': 'العودة إلى 3 فئات', 'Voir le classement': 'عرض الترتيب', 'Mêmes filtres, même seuil de matchs et même mode que le tableau ci-dessous': 'نفس المرشحات ونفس الحد الأدنى للمباريات ونفس النمط كالجدول أدناه', 'minimum': 'الحد الأدنى', 'tirs': 'محاولات', 'Temps fort de la journée': 'لحظة الجولة', 'Mesure : évaluation FIBA (colonne de la feuille, sinon points + rebonds + passes + interceptions + contres − tirs et lancers manqués − pertes). Matchs terminés de la journée.': 'المقياس: تقييم FIBA (عمود الورقة، وإلا النقاط + الكرات المرتدة + التمريرات + الاعتراضات + الصدّات − الرميات الضائعة − الكرات المفقودة). مباريات الجولة المنتهية.', 'Ex æquo au sommet : départage alphabétique.': 'تعادل في الصدارة: الترتيب أبجدي.', 'Rechercher': 'بحث', 'Fermer': 'إغلاق', 'Club, joueur ou match (ex. JSK, Ben…)': 'نادٍ أو لاعب أو مباراة (مثال JSK)', 'Club, joueur ou match': 'نادٍ أو لاعب أو مباراة', 'Tape au moins deux lettres : sigle, nom de club ou de joueur.': 'اكتب حرفين على الأقل: رمز النادي أو اسم النادي أو اللاعب.', 'Aucun résultat.': 'لا توجد نتائج.', 'Club': 'نادٍ', 'Joueur': 'لاعب', 'Match': 'مباراة', 'homonyme': 'تشابه أسماء', 'Dernières apparitions': 'آخر المشاركات', 'Sur la feuille, non entré en jeu': 'في ورقة المباراة، لم يشارك', 'Sur la feuille, temps de jeu non renseigné': 'في ورقة المباراة، دقائق اللعب غير مسجّلة', 'Absent de la feuille de match': 'غير موجود في ورقة المباراة', 'Matchs terminés de son équipe depuis sa première apparition. Absent de la feuille, non entré et zéro réel sont distingués ; une valeur manquante n’est jamais remplacée par zéro.': 'مباريات فريقه المنتهية منذ أول ظهور له. نميّز بين الغياب عن الورقة وعدم المشاركة والصفر الفعلي، ولا تُعوَّض القيمة الغائبة بصفر.', 'Suivre ce joueur': 'تابع هذا اللاعب', 'Joueur suivi ✓': 'لاعب متابَع ✓', 'Identité pas encore stabilisée : ce joueur ne peut pas être suivi.': 'هوية اللاعب غير مثبّتة بعد: لا يمكن متابعته.', 'Mes joueurs suivis': 'اللاعبون الذين أتابعهم', 'Sur cet appareil': 'على هذا الجهاز', 'Retirer': 'إزالة', 'Joueur suivi sans feuille sur cette saison ou cette compétition.': 'لاعب متابَع دون ورقة مباراة في هذا الموسم أو هذه المسابقة.', 'Aucun match terminé pour l’instant.': 'لا توجد مباراة منتهية حاليًا.', 'Comparateur': 'المقارنة', 'Inverser': 'تبديل', 'Réinitialiser': 'إعادة الضبط', 'Copier le lien': 'نسخ الرابط', 'Lien copié': 'تم نسخ الرابط', 'Copie impossible : utilise l’adresse de la page.': 'تعذّر النسخ: استعمل عنوان الصفحة.', 'Vue d’ensemble': 'نظرة عامة', 'Effectif': 'التشكيلة', 'Statistiques': 'الإحصائيات', 'Records': 'الأرقام القياسية', 'Sections du club': 'أقسام النادي', 'Sections du joueur': 'أقسام اللاعب', 'à': 'إلى', 'Catégories du lexique': 'فئات المعجم', 'Tendances': 'المنحى', 'Choisis un joueur dans « Comparer à » pour afficher le face-à-face.': 'اختر لاعبًا في « قارن بـ » لعرض المواجهة.', 'Joueurs observés': 'اللاعبون المسجّلون', 'Effectif déduit des feuilles de match importées : ce n’est pas la liste officielle du club.': 'تشكيلة مستخلصة من أوراق المباريات المستوردة، وليست القائمة الرسمية للنادي.', 'Suivre ce club': 'تابع هذا النادي', 'Club suivi ✓': 'نادٍ متابَع ✓', 'Sur cet appareil, sans compte : ton club passe en tête de la journée.': 'على هذا الجهاز ودون حساب: يظهر ناديك أولًا في الجولة.', 'Sur cet appareil : ce club passe en tête de la journée. Appuie à nouveau pour ne plus le suivre.': 'على هذا الجهاز: يظهر هذا النادي أولًا في الجولة. اضغط مجددًا لإلغاء المتابعة.', 'Prochain match': 'المباراة القادمة', 'Aucun match à venir dans le calendrier publié.': 'لا توجد مباراة قادمة في الرزنامة المنشورة.', 'Général': 'عام', 'Domicile': 'على أرضه', 'Extérieur': 'خارج أرضه', 'Matchs pris en compte': 'المباريات المحتسبة', 'V–D': 'ف–خ', 'Classement recalculé sur les matchs à domicile uniquement.': 'ترتيب محسوب من المباريات على الأرض فقط.', 'Classement recalculé sur les matchs à l’extérieur uniquement.': 'ترتيب محسوب من المباريات خارج الأرض فقط.', 'heure de Tunis': 'بتوقيت تونس', 'Voter MVP': 'صوّت لأفضل لاعب', 'Voir le MVP des fans': 'أفضل لاعب حسب المشجعين', 'Se connecter': 'تسجيل الدخول', 'feuilles de match validées sur': 'ورقة موثّقة من أصل', 'Connexion impossible : vérifie ton réseau puis réessaie.': 'تعذّر الاتصال: تحقّق من الشبكة ثم أعد المحاولة.', 'Le serveur ne répond pas pour le moment. Réessaie dans un instant.': 'الخادم لا يستجيب حاليًا. أعد المحاولة بعد لحظات.', 'Réessayer': 'إعادة المحاولة', 'Tableau': 'جدول', 'défilement horizontal': 'تمرير أفقي', 'Match à la une': 'مباراة الجولة', 'Ce vote n’est plus disponible : voici l’espace fans de la journée.': 'هذا التصويت لم يعد متاحًا: إليك فضاء المشجعين لهذه الجولة.', 'Prochaine journée': 'الجولة القادمة', 'Comparer': 'قارن', 'À la une': 'أبرز مباراة', 'Ton club suivi joue dans cette journée': 'فريقك المتابَع يلعب في هذه الجولة', 'Prochaine rencontre ouverte de la journée': 'أقرب مباراة مفتوحة في الجولة', 'Plus petit écart final de la journée': 'أصغر فارق نهائي في الجولة', 'meilleur marqueur de chaque équipe': 'أفضل مسجّل في كل فريق', 'Meilleur marqueur moyen de chaque équipe': 'أفضل معدل تسجيل في كل فريق', 'au moins': 'على الأقل', 'joueurs éligibles': 'لاعبين مؤهّلين', 'Moyennes d’équipe : pas assez de joueurs éligibles des deux côtés.': 'معدلات الفريقين: لا يوجد عدد كافٍ من اللاعبين المؤهّلين لدى الجانبين.', 'Duel du match': 'مواجهة المباراة', 'Duel à suivre': 'مواجهة مرتقبة', 'Comparateur complet': 'المقارنة الكاملة', 'Matchs de la journée': 'مباريات الجولة', 'résultats': 'نتائج', 'rencontres': 'مباريات', 'rencontre': 'مباراة', 'Classement actuel': 'الترتيب الحالي', 'Classement à ce jour, pas à la date de cette journée.': 'الترتيب حتى اليوم، وليس بتاريخ هذه الجولة.', 'Filtres': 'المرشّحات', 'Plus': 'المزيد', 'Clubs': 'الأندية', 'Navigation mobile': 'التنقّل', 'Les statistiques publiques ne sont pas encore ouvertes. Cet espace est réservé aux comptes pro : connecte-toi ci-dessous.': 'الإحصائيات العامة غير مفتوحة بعد. هذا الفضاء مخصّص للحسابات المهنية: سجّل الدخول أدناه.', 'Résumé': 'الملخص', 'Feuille': 'الورقة', 'Analyse': 'التحليل', 'Match terminé': 'انتهت المباراة', 'Date inconnue': 'تاريخ غير معروف', 'Plus grand écart sur une période': 'أكبر فارق في فترة واحدة', 'Écart cumulé en fin de période': 'الفارق التراكمي في نهاية كل فترة', 'Périodes incomplètes : la courbe du score est masquée.': 'الفترات غير مكتملة: منحنى النتيجة مخفي.', 'Total': 'المجموع', 'Trier': 'ترتيب', 'Numéro': 'الرقم', 'Titulaires': 'الأساسيون', 'Vue compacte': 'عرض مختصر', 'Toutes les colonnes': 'كل الأعمدة', 'PD': 'تمريرات', '2 PTS': 'نقطتان', '3 PTS': '3 نقاط', 'LF': 'رميات حرة', 'RO': 'ارتداد هجومي', 'RD': 'ارتداد دفاعي', 'INT': 'اعتراض', 'CTR': 'صدّ', 'FTE': 'أخطاء', 'BP': 'كرات ضائعة', '+/-': '+/-', 'N’est pas entré en jeu': 'لم يشارك', '★ titulaire. Les joueurs non entrés ne comptent pas dans les moyennes.': '★ أساسي. اللاعبون الذين لم يشاركوا لا يُحتسبون في المعدلات.', 'Tirs à 2 pts': 'رميات بنقطتين', 'Tirs à 3 pts': 'رميات بثلاث نقاط', 'Lancers francs': 'الرميات الحرة', 'Rebonds offensifs': 'الارتدادات الهجومية', 'Volumes du match': 'أحجام المباراة', 'Volume d’abord, pourcentage ensuite. Taux de rebond offensif : RO ÷ (RO + RD adverses).': 'الحجم أولًا ثم النسبة. نسبة الارتداد الهجومي: الارتدادات الهجومية ÷ (الهجومية + الدفاعية للمنافس).', 'du total': 'من المجموع', 'Indisponible : titulaires ou total non vérifiés': 'غير متاح: الأساسيون أو المجموع غير موثّقين', 'Points des remplaçants': 'نقاط البدلاء', 'Points des joueurs entrés sans être titulaires, sur tout le match. Ne mesure ni une rotation ni l’efficacité d’un cinq.': 'نقاط اللاعبين الذين دخلوا دون أن يكونوا أساسيين، طوال المباراة. لا تقيس تشكيلة ولا فعالية خماسي.', 'Statistiques collectives indisponibles pour ce match.': 'الإحصائيات الجماعية غير متاحة لهذه المباراة.', 'Les deux clubs': 'الفريقان', 'titulaire': 'أساسي', 'Leaders du match': 'متصدّرو المباراة', 'Donnée absente de la feuille pour ce match.': 'المعطى غير موجود في ورقة هذه المباراة.', 'Aucun joueur au-dessus de zéro : pas de leader dans cette catégorie.': 'لا يوجد لاعب فوق الصفر: لا متصدّر في هذه الفئة.', 'Ex æquo au même rang. Le MVP des fans est un vote distinct.': 'المتساوون في المرتبة نفسها. أفضل لاعب حسب المشجعين تصويت منفصل.', 'Ce match': 'هذه المباراة', 'moyenne par match sur les matchs terminés.': 'المعدل لكل مباراة من المباريات المنتهية.', 'Identité du joueur en cours de vérification : seule la ligne de ce match est affichée.': 'هوية اللاعب قيد التحقق: يُعرض سطر هذه المباراة فقط.', 'Fermer': 'إغلاق', 'Journal des matchs': 'سجل المباريات', 'Fiche complète': 'الملف الكامل', 'Chargement du calendrier…': 'جارٍ تحميل الرزنامة…', 'Calendrier indisponible : seuls les résultats sont affichés.': 'الرزنامة غير متاحة: تُعرض النتائج فقط.', 'Domicile et extérieur inversés par rapport au calendrier : à vérifier, pronostics non réattribués.': 'الأرض والضيف معكوسان مقارنة بالرزنامة: قيد المراجعة، ولم تُنقل التوقّعات.', 'Phase de la journée non renseignée.': 'مرحلة الجولة غير محدّدة.', 'Statistiques détaillées pas encore disponibles pour ce match.': 'الإحصائيات المفصّلة غير متاحة بعد لهذه المباراة.', 'Match terminé, score bientôt disponible. Pronostics clos.': 'انتهت المباراة، وستظهر النتيجة قريبًا. التوقّعات مغلقة.', 'Pronostics clos.': 'التوقّعات مغلقة.', 'Cette affiche n’est plus disponible : voici l’espace fans de la saison.': 'هذه المباراة لم تعد متاحة: إليك فضاء المشجعين لهذا الموسم.', 'matchs': 'مباريات', 'match': 'مباراة', 'Masquer les scores': 'إخفاء النتائج', 'Meilleurs marqueurs du match': 'أفضل مسجّلي المباراة', 'Meilleurs marqueurs de la saison': 'أفضل مسجّلي الموسم', 'Statistiques individuelles bientôt disponibles.': 'الإحصائيات الفردية متاحة قريبًا.', 'Pronostiquer': 'توقّع النتيجة', 'Regarder sur Diwan Sport': 'شاهد على ديوان سبور', 'En cours': 'جارية الآن', 'Match en cours. Le score s’affichera ici après le match ; en direct, suis-le sur le diffuseur.': 'المباراة جارية. ستظهر النتيجة هنا بعد نهايتها؛ لمتابعتها مباشرة، شاهدها لدى الناقل.', 'Aucun match pour cette journée.': 'لا توجد مباريات في هذه الجولة.',
  'Résumé du match': 'ملخّص المباراة', 'Records de la saison': 'أرقام الموسم القياسية', 'Records du club': 'أرقام النادي القياسية', 'Meilleure performance sur un match, selon les filtres en cours. Touchez une ligne pour ouvrir le match.': 'أفضل أداء في مباراة واحدة، حسب الفلاتر الحالية. المس سطرًا لفتح المباراة.', 'Avant-match': 'قبل المباراة',
  // En-têtes visuels
  'victoires de suite': 'انتصارات متتالية', 'Meilleure attaque': 'أفضل هجوم', 'Meilleure défense': 'أفضل دفاع', 'Rang': 'المركز', 'Bilan': 'الحصيلة', 'PTS marqués': 'النقاط المسجّلة', 'PTS encaissés': 'النقاط المقبولة', 'Différentiel': 'الفارق', 'Meilleur marqueur de l’équipe': 'أفضل مسجّل في الفريق', 'Top 10 marqueurs': 'أفضل 10 مسجّلين', 'Double-double': 'دبل-دبل', 'Record': 'الرقم القياسي', 'Terminé': 'انتهت',
  // Navigation et en-tête
  'La journée': 'الجولة', 'Actualités': 'الأخبار', 'Classement': 'الترتيب', 'Stats': 'الإحصائيات', 'Leaders': 'المتصدرون', 'Joueurs': 'اللاعبون',
  'Équipes': 'الفرق', 'Matchs': 'المباريات', 'Scouting': 'تحليل المنافس', 'Coaching': 'التدريب', 'Impact collectif': 'التأثير الجماعي',
  'Lexique': 'المعجم', 'Méthode': 'المنهجية', 'Accès public': 'دخول عام', 'Espace pro': 'الفضاء المهني', 'Déconnexion': 'خروج',
  'Validation joueurs': 'التحقق من اللاعبين', 'Fans': 'المشجعون', 'Espace fans': 'فضاء المشجعين',
  'Vote pour le MVP de chaque match et l’équipe type de la journée, pronostique les prochains matchs.': 'صوّت لأفضل لاعب في كل مباراة ولتشكيلة الجولة، وتوقّع نتائج المباريات القادمة.', 'Voter →': 'صوّت ←', 'Aller au contenu': 'الانتقال إلى المحتوى',
  // Filtres
  'Saison': 'الموسم', 'Compétition': 'المسابقة', 'bientôt': 'قريبًا', 'Phase': 'المرحلة', 'Journée': 'الجولة', 'Équipe': 'الفريق',
  'Équipe mise en avant': 'الفريق المميز', 'Dernière journée': 'آخر جولة', 'Toutes': 'الكل', 'Phase aller': 'مرحلة الذهاب', 'Phase retour': 'مرحلة الإياب',
  // La journée
  'Résultats': 'النتائج', 'Fiche du match': 'ورقة المباراة', 'Meilleur marqueur': 'أفضل مسجّل', 'Meilleur rebondeur': 'أفضل مُتابِع',
  'Meilleur passeur': 'أفضل مُمرّر', 'Top 5 de la journée': 'أفضل 5 لاعبين في الجولة', 'Partager l’image': 'مشاركة الصورة',
  'Image en cours…': 'جارٍ إنشاء الصورة…', 'Image téléchargée': 'تم تنزيل الصورة', 'Échec, réessayer': 'تعذّر، أعد المحاولة',
  'Classement complet': 'الترتيب الكامل', 'Box scores de cette journée pas encore validés.': 'لم يتم التحقق بعد من إحصائيات مباريات هذه الجولة.',
  'Classés par évaluation FIBA (points + rebonds + passes + interceptions + contres − tirs manqués − pertes).': 'الترتيب حسب تقييم FIBA (النقاط + المتابعات + التمريرات الحاسمة + الاعتراضات + الصدّ − الرميات الضائعة − الكرات الضائعة).',
  'Aucun match pour cette saison.': 'لا توجد مباريات لهذا الموسم.', 'pts': 'نقطة', 'reb': 'متابعة', 'pd': 'تمريرة',
  // En-têtes de tableaux
  'Joueur': 'اللاعب', 'ÉVAL': 'التقييم', 'PTS': 'نقاط', 'REB': 'متابعات', 'AST': 'تمريرات', 'V': 'ف', 'D': 'خ',
  'MJ': 'لعب', 'Écart': 'الفارق', 'Pts': 'نقاط الترتيب', 'PF': 'له', 'PA': 'عليه', 'Diff': 'الفرق', 'Dom.': 'داخل', 'Ext.': 'خارج',
  '5 derniers': 'آخر 5', 'Série': 'السلسلة', 'Nom': 'الاسم', 'MIN': 'دقائق',
  // Projection
  'Projection de fin de phase régulière': 'توقّعات نهاية المرحلة العادية', 'V actuelles': 'الانتصارات الحالية', 'Restants': 'المتبقية', 'V projetées': 'الانتصارات المتوقعة', 'Top 4': 'المربع الذهبي', 'Play-offs': 'الأدوار النهائية', 'Zone play-offs': 'منطقة التأهل للأدوار النهائية', 'Chances de finir dans les 6 premiers': 'حظوظ إنهاء المرحلة ضمن الستة الأوائل', '1er': 'الأول',
  // Espace pro et connexion
  'Se connecter à HoopSalla Pro': 'الدخول إلى هوب سلة برو', 'HoopSalla Pro': 'هوب سلة برو', 'Les statistiques d’équipe de ce match ne sont pas encore disponibles.': 'إحصائيات الفريقين في هذه المباراة غير متوفرة بعد.', 'Retour aux stats publiques': 'العودة إلى الإحصائيات العامة',
  'Mot de passe de l\'espace': 'كلمة المرور',
  // Fiches joueurs et équipes
  'Administration': 'الإدارة', 'Rédaction': 'التحرير', 'Fiche du club': 'بطاقة النادي', 'Fiche du joueur': 'بطاقة اللاعب', 'Ville': 'المدينة', 'Fondation': 'التأسيس', 'Salle': 'القاعة', 'Couleurs': 'الألوان',
  'Site officiel': 'الموقع الرسمي', 'Wikipédia': 'ويكيبيديا', 'Logo': 'شعار', 'Poste': 'المركز', 'Taille': 'الطول', 'Poids': 'الوزن', 'Naissance': 'الولادة',
  'Nationalité': 'الجنسية', 'Main': 'اليد', 'droitier': 'أيمن', 'gaucher': 'أعسر', 'ans': 'سنة', 'Sources': 'المصادر',
  'Transferts': 'الانتقالات', 'International': 'دولي', 'Palmarès': 'الألقاب', 'Carrière': 'المسيرة', 'Autres faits': 'معلومات أخرى',
  'Mon compte': 'حسابي',
  'Comptes': 'الحسابات',
  'Confidentialité': 'الخصوصية',
  'Formule Performance': 'باقة Performance',
  'Formule': 'الباقة',
  'Valable jusqu’au': 'صالحة إلى غاية',
  'Sans date de fin': 'دون تاريخ نهاية',
  'Rôle': 'الدور',
  'E-mail': 'البريد الإلكتروني',
  'Changer le mot de passe': 'تغيير كلمة المرور',
  'Nouveau mot de passe (10 caractères au moins)': 'كلمة مرور جديدة (10 أحرف على الأقل)',
  'Enregistrer': 'حفظ',
  'Mot de passe enregistré.': 'تم حفظ كلمة المرور.',
  'Mot de passe': 'كلمة المرور',
  'E-mail du compte': 'البريد الإلكتروني للحساب',
  'Compte club, recruteur ou média : e-mail et mot de passe. Accès pro partagé : mot de passe seul.': 'حساب نادٍ أو وكيل أو وسيلة إعلام: البريد الإلكتروني وكلمة المرور. دخول مهني مشترك: كلمة المرور فقط.',
  'Connexion…': 'جارٍ الاتصال…',
  'Réseau indisponible : vérifie ta connexion.': 'الشبكة غير متاحة: تحقّق من اتصالك.',
  'Erreur serveur': 'خطأ في الخادم',
  'Réponse inattendue du serveur.': 'ردّ غير متوقع من الخادم.',
  'Essentiel': 'Essentiel (أساسية)',
  'Performance': 'Performance',
  'Recruteur': 'وكيل لاعبين',
  'Médias': 'وسائل الإعلام',
  'Pilote': 'تجريبية',
  'Responsable du compte': 'مسؤول الحساب',
  'Entraîneur': 'مدرّب',
  'Analyste': 'محلّل',
  'Dirigeant': 'مسيّر',
  'E-mail ou mot de passe incorrect': 'البريد الإلكتروني أو كلمة المرور غير صحيحة',
  'E-mail ou mot de passe invalide': 'البريد الإلكتروني أو كلمة المرور غير صالحة',
  'Aucun abonnement actif pour ce compte': 'لا يوجد اشتراك نشط لهذا الحساب',
  'Trop de tentatives, réessaie dans quelques minutes': 'محاولات كثيرة، أعد المحاولة بعد دقائق',
  'Session expirée': 'انتهت الجلسة',
  'Session expirée ou abonnement inactif': 'انتهت الجلسة أو الاشتراك غير نشط',
  'Mot de passe : 10 caractères au moins': 'كلمة المرور: 10 أحرف على الأقل',
  'Connexion indisponible pour le moment': 'الاتصال غير متاح حاليًا',
};

export const EN = {
  'Homme du match': 'Player of the game',
  'Tableau complet': 'Full table', 'Top 5 par catégorie': 'Top 5 by category', 'Pour les clubs et les staffs': 'For clubs and staff', 'Tous les matchs': 'All games', 'À venir': 'Upcoming', 'Centre des statistiques': 'Stats centre', 'Catégories phares': 'Key categories', 'Toutes les catégories': 'All categories', 'Revenir aux 3 catégories': 'Back to 3 categories', 'Voir le classement': 'See the ranking', 'Mêmes filtres, même seuil de matchs et même mode que le tableau ci-dessous': 'Same filters, game threshold and mode as the table below', 'minimum': 'minimum', 'tirs': 'attempts', 'Temps fort de la journée': 'Matchday highlight', 'Mesure : évaluation FIBA (colonne de la feuille, sinon points + rebonds + passes + interceptions + contres − tirs et lancers manqués − pertes). Matchs terminés de la journée.': 'Measure: FIBA efficiency (box score column, otherwise points + rebounds + assists + steals + blocks − missed shots and free throws − turnovers). Games played this matchday.', 'Ex æquo au sommet : départage alphabétique.': 'Tie at the top: alphabetical order.', 'Rechercher': 'Search', 'Fermer': 'Close', 'Club, joueur ou match (ex. JSK, Ben…)': 'Club, player or game (e.g. JSK, Ben…)', 'Club, joueur ou match': 'Club, player or game', 'Tape au moins deux lettres : sigle, nom de club ou de joueur.': 'Type at least two letters: club code, club or player name.', 'Aucun résultat.': 'No results.', 'Club': 'Club', 'Joueur': 'Player', 'Match': 'Game', 'homonyme': 'same name', 'Dernières apparitions': 'Latest appearances', 'Sur la feuille, non entré en jeu': 'On the sheet, did not play', 'Sur la feuille, temps de jeu non renseigné': 'On the sheet, minutes not recorded', 'Absent de la feuille de match': 'Not on the box score', 'Matchs terminés de son équipe depuis sa première apparition. Absent de la feuille, non entré et zéro réel sont distingués ; une valeur manquante n’est jamais remplacée par zéro.': 'Games played by the player’s team since their first appearance. Not on the sheet, did not play and a real zero are kept apart; a missing value is never replaced by zero.', 'Suivre ce joueur': 'Follow this player', 'Joueur suivi ✓': 'Following ✓', 'Identité pas encore stabilisée : ce joueur ne peut pas être suivi.': 'Identity not yet confirmed: this player cannot be followed.', 'Mes joueurs suivis': 'Players I follow', 'Sur cet appareil': 'On this device', 'Retirer': 'Remove', 'Joueur suivi sans feuille sur cette saison ou cette compétition.': 'Followed player with no box score in this season or competition.', 'Aucun match terminé pour l’instant.': 'No game played yet.', 'Comparateur': 'Comparison', 'Inverser': 'Swap', 'Réinitialiser': 'Reset', 'Copier le lien': 'Copy link', 'Lien copié': 'Link copied', 'Copie impossible : utilise l’adresse de la page.': 'Copy failed: use the page address.', 'Vue d’ensemble': 'Overview', 'Effectif': 'Roster', 'Statistiques': 'Stats', 'Records': 'Records', 'Sections du club': 'Club sections', 'Sections du joueur': 'Player sections', 'à': 'to', 'Catégories du lexique': 'Glossary categories', 'Tendances': 'Trends', 'Choisis un joueur dans « Comparer à » pour afficher le face-à-face.': 'Pick a player in “Compare with” to show the head-to-head.', 'Joueurs observés': 'Observed players', 'Effectif déduit des feuilles de match importées : ce n’est pas la liste officielle du club.': 'Roster inferred from imported box scores, not the club’s official list.', 'Suivre ce club': 'Follow this club', 'Club suivi ✓': 'Following ✓', 'Sur cet appareil, sans compte : ton club passe en tête de la journée.': 'On this device, no account needed: your club comes first on the matchday.', 'Sur cet appareil : ce club passe en tête de la journée. Appuie à nouveau pour ne plus le suivre.': 'On this device: this club comes first on the matchday. Tap again to unfollow.', 'Prochain match': 'Next game', 'Aucun match à venir dans le calendrier publié.': 'No upcoming game in the published calendar.', 'Général': 'Overall', 'Domicile': 'Home', 'Extérieur': 'Away', 'Matchs pris en compte': 'Games counted', 'V–D': 'W–L', 'Classement recalculé sur les matchs à domicile uniquement.': 'Standings recalculated from home games only.', 'Classement recalculé sur les matchs à l’extérieur uniquement.': 'Standings recalculated from away games only.', 'heure de Tunis': 'Tunis time', 'Voter MVP': 'Vote MVP', 'Voir le MVP des fans': 'See the fans’ MVP', 'Se connecter': 'Sign in', 'feuilles de match validées sur': 'verified box scores out of', 'Connexion impossible : vérifie ton réseau puis réessaie.': 'Cannot connect: check your network and try again.', 'Le serveur ne répond pas pour le moment. Réessaie dans un instant.': 'The server is not responding right now. Try again in a moment.', 'Réessayer': 'Try again', 'Tableau': 'Table', 'défilement horizontal': 'scrolls horizontally', 'Match à la une': 'Featured game', 'Ce vote n’est plus disponible : voici l’espace fans de la journée.': 'This vote is no longer available: here is the matchday fan zone.', 'Prochaine journée': 'Next matchday', 'Comparer': 'Compare', 'À la une': 'Featured', 'Ton club suivi joue dans cette journée': 'Your followed club plays this matchday', 'Prochaine rencontre ouverte de la journée': 'Next open game of the matchday', 'Plus petit écart final de la journée': 'Closest final margin of the matchday', 'meilleur marqueur de chaque équipe': 'top scorer of each team', 'Meilleur marqueur moyen de chaque équipe': 'Best scoring average on each team', 'au moins': 'at least', 'joueurs éligibles': 'eligible players', 'Moyennes d’équipe : pas assez de joueurs éligibles des deux côtés.': 'Team averages: not enough eligible players on both sides.', 'Duel du match': 'Game duel', 'Duel à suivre': 'Duel to watch', 'Comparateur complet': 'Full comparison', 'Matchs de la journée': 'Matchday games', 'résultats': 'results', 'rencontres': 'games', 'rencontre': 'game', 'Classement actuel': 'Current standings', 'Classement à ce jour, pas à la date de cette journée.': 'Standings as of today, not as of this matchday.', 'Filtres': 'Filters', 'Plus': 'More', 'Clubs': 'Clubs', 'Navigation mobile': 'Mobile navigation', 'Les statistiques publiques ne sont pas encore ouvertes. Cet espace est réservé aux comptes pro : connecte-toi ci-dessous.': 'Public stats are not open yet. This area is for pro accounts: sign in below.', 'Résumé': 'Summary', 'Feuille': 'Box score', 'Analyse': 'Analysis', 'Match terminé': 'Final', 'Date inconnue': 'Unknown date', 'Plus grand écart sur une période': 'Biggest margin in a period', 'Écart cumulé en fin de période': 'Running margin at the end of each period', 'Périodes incomplètes : la courbe du score est masquée.': 'Incomplete periods: the score chart is hidden.', 'Total': 'Total', 'Trier': 'Sort', 'Numéro': 'Number', 'Titulaires': 'Starters', 'Vue compacte': 'Compact view', 'Toutes les colonnes': 'All columns', 'PD': 'AST', '2 PTS': '2PT', '3 PTS': '3PT', 'LF': 'FT', 'RO': 'OREB', 'RD': 'DREB', 'INT': 'STL', 'CTR': 'BLK', 'FTE': 'PF', 'BP': 'TOV', '+/-': '+/-', 'N’est pas entré en jeu': 'Did not play', '★ titulaire. Les joueurs non entrés ne comptent pas dans les moyennes.': '★ starter. Players who did not play are not counted in averages.', 'Tirs à 2 pts': '2-point shots', 'Tirs à 3 pts': '3-point shots', 'Lancers francs': 'Free throws', 'Rebonds offensifs': 'Offensive rebounds', 'Volumes du match': 'Game volumes', 'Volume d’abord, pourcentage ensuite. Taux de rebond offensif : RO ÷ (RO + RD adverses).': 'Volume first, percentage second. Offensive rebound rate: OREB ÷ (OREB + opponent DREB).', 'du total': 'of the total', 'Indisponible : titulaires ou total non vérifiés': 'Unavailable: starters or total not verified', 'Points des remplaçants': 'Bench points', 'Points des joueurs entrés sans être titulaires, sur tout le match. Ne mesure ni une rotation ni l’efficacité d’un cinq.': 'Points by players who came off the bench, over the whole game. Measures neither a rotation nor a lineup’s efficiency.', 'Statistiques collectives indisponibles pour ce match.': 'Team stats unavailable for this game.', 'Les deux clubs': 'Both teams', 'titulaire': 'starter', 'Leaders du match': 'Game leaders', 'Donnée absente de la feuille pour ce match.': 'Not recorded on this game’s box score.', 'Aucun joueur au-dessus de zéro : pas de leader dans cette catégorie.': 'No player above zero: no leader in this category.', 'Ex æquo au même rang. Le MVP des fans est un vote distinct.': 'Ties share a rank. The fans’ MVP is a separate vote.', 'Ce match': 'This game', 'moyenne par match sur les matchs terminés.': 'per-game average over games played.', 'Identité du joueur en cours de vérification : seule la ligne de ce match est affichée.': 'Player identity under review: only this game’s line is shown.', 'Fermer': 'Close', 'Journal des matchs': 'Game log', 'Fiche complète': 'Full profile', 'Chargement du calendrier…': 'Loading the schedule…', 'Calendrier indisponible : seuls les résultats sont affichés.': 'Schedule unavailable: only results are shown.', 'Domicile et extérieur inversés par rapport au calendrier : à vérifier, pronostics non réattribués.': 'Home and away reversed compared with the schedule: under review, predictions not reassigned.', 'Phase de la journée non renseignée.': 'Phase of this matchday not set.', 'Statistiques détaillées pas encore disponibles pour ce match.': 'Detailed stats not yet available for this game.', 'Match terminé, score bientôt disponible. Pronostics clos.': 'Game over, score coming soon. Predictions closed.', 'Pronostics clos.': 'Predictions closed.', 'Cette affiche n’est plus disponible : voici l’espace fans de la saison.': 'This fixture is no longer available: here is the season’s fan zone.', 'matchs': 'games', 'match': 'game', 'Masquer les scores': 'Hide scores', 'Meilleurs marqueurs du match': 'Game top scorers', 'Meilleurs marqueurs de la saison': 'Season top scorers', 'Statistiques individuelles bientôt disponibles.': 'Player stats coming soon.', 'Pronostiquer': 'Make a prediction', 'Regarder sur Diwan Sport': 'Watch on Diwan Sport', 'En cours': 'Live', 'Match en cours. Le score s’affichera ici après le match ; en direct, suis-le sur le diffuseur.': 'Game in progress. The score will appear here after the game; follow it live on the broadcaster.', 'Aucun match pour cette journée.': 'No games for this matchday.',
  'Résumé du match': 'Game recap', 'Records de la saison': 'Season records', 'Records du club': 'Club records', 'Meilleure performance sur un match, selon les filtres en cours. Touchez une ligne pour ouvrir le match.': 'Best single-game performance, with the current filters. Tap a row to open the game.', 'Avant-match': 'Preview',
  // En-têtes visuels
  'victoires de suite': 'wins in a row', 'Meilleure attaque': 'Best offense', 'Meilleure défense': 'Best defense', 'Rang': 'Rank', 'Bilan': 'Record', 'PTS marqués': 'PTS scored', 'PTS encaissés': 'PTS allowed', 'Différentiel': 'Differential', 'Meilleur marqueur de l’équipe': 'Team top scorer', 'Top 10 marqueurs': 'Top 10 scorers', 'Double-double': 'Double-double', 'Record': 'Season high', 'Terminé': 'Final',
  // Navigation et en-tête
  'La journée': 'Matchday', 'Actualités': 'News', 'Classement': 'Standings', 'Stats': 'Stats', 'Leaders': 'Leaders', 'Joueurs': 'Players',
  'Équipes': 'Teams', 'Matchs': 'Games', 'Scouting': 'Scouting', 'Coaching': 'Coaching', 'Impact collectif': 'Team impact',
  'Lexique': 'Glossary', 'Méthode': 'Methodology', 'Accès public': 'Public access', 'Espace pro': 'Pro area', 'Déconnexion': 'Log out',
  'Validation joueurs': 'Player validation', 'Fans': 'Fans', 'Espace fans': 'Fan zone',
  'Vote pour le MVP de chaque match et l’équipe type de la journée, pronostique les prochains matchs.': 'Vote for each game’s MVP and the team of the matchday, and predict upcoming games.', 'Voter →': 'Vote →', 'Aller au contenu': 'Skip to content',
  // Filtres
  'Saison': 'Season', 'Compétition': 'Competition', 'bientôt': 'coming soon', 'Phase': 'Phase', 'Journée': 'Matchday', 'Équipe': 'Team',
  'Équipe mise en avant': 'Highlighted team', 'Dernière journée': 'Latest matchday', 'Toutes': 'All', 'Phase aller': 'First leg', 'Phase retour': 'Second leg',
  // La journée
  'Résultats': 'Results', 'Fiche du match': 'Box score', 'Meilleur marqueur': 'Top scorer', 'Meilleur rebondeur': 'Top rebounder',
  'Meilleur passeur': 'Top passer', 'Top 5 de la journée': 'Top 5 of the matchday', 'Partager l’image': 'Share image',
  'Image en cours…': 'Creating image…', 'Image téléchargée': 'Image downloaded', 'Échec, réessayer': 'Failed, try again',
  'Classement complet': 'Full standings', 'Box scores de cette journée pas encore validés.': 'Box scores for this matchday are not validated yet.',
  'Classés par évaluation FIBA (points + rebonds + passes + interceptions + contres − tirs manqués − pertes).': 'Ranked by FIBA efficiency (points + rebounds + assists + steals + blocks − missed shots − turnovers).',
  'Aucun match pour cette saison.': 'No games for this season.', 'pts': 'pts', 'reb': 'reb', 'pd': 'ast',
  // En-têtes de tableaux
  'Joueur': 'Player', 'ÉVAL': 'EFF', 'PTS': 'PTS', 'REB': 'REB', 'AST': 'AST', 'V': 'W', 'D': 'L',
  'MJ': 'GP', 'Écart': 'GB', 'Pts': 'Pts', 'PF': 'PF', 'PA': 'PA', 'Diff': 'Diff', 'Dom.': 'Home', 'Ext.': 'Away',
  '5 derniers': 'Last 5', 'Série': 'Streak', 'Nom': 'Name', 'MIN': 'MIN',
  // Projection
  'Projection de fin de phase régulière': 'Regular season projection', 'V actuelles': 'Current W', 'Restants': 'Left', 'V projetées': 'Projected W', 'Top 4': 'Top 4', '1er': '1st', 'Play-offs': 'Playoffs', 'Zone play-offs': 'Playoff spot', 'Chances de finir dans les 6 premiers': 'Chances of finishing in the top 6',
  // Espace pro et connexion
  'Se connecter à HoopSalla Pro': 'Sign in to HoopSalla Pro', 'HoopSalla Pro': 'HoopSalla Pro', 'Les statistiques d’équipe de ce match ne sont pas encore disponibles.': 'Team stats for this game are not available yet.', 'Retour aux stats publiques': 'Back to public stats',
  'Mot de passe de l\'espace': 'Password',
  // Fiches joueurs et équipes
  'Administration': 'Admin', 'Rédaction': 'Newsroom', 'Fiche du club': 'Club profile', 'Fiche du joueur': 'Player profile', 'Ville': 'City', 'Fondation': 'Founded', 'Salle': 'Arena', 'Couleurs': 'Colours',
  'Site officiel': 'Official website', 'Wikipédia': 'Wikipedia', 'Logo': 'Logo', 'Poste': 'Position', 'Taille': 'Height', 'Poids': 'Weight', 'Naissance': 'Born',
  'Nationalité': 'Nationality', 'Main': 'Hand', 'droitier': 'right-handed', 'gaucher': 'left-handed', 'ans': 'years old', 'Sources': 'Sources',
  'Transferts': 'Transfers', 'International': 'International', 'Palmarès': 'Honours', 'Carrière': 'Career', 'Autres faits': 'Other facts',
  'Mon compte': 'My account',
  'Comptes': 'Accounts',
  'Confidentialité': 'Privacy',
  'Formule Performance': 'Performance plan',
  'Formule': 'Plan',
  'Valable jusqu’au': 'Valid until',
  'Sans date de fin': 'No end date',
  'Rôle': 'Role',
  'E-mail': 'Email',
  'Changer le mot de passe': 'Change password',
  'Nouveau mot de passe (10 caractères au moins)': 'New password (at least 10 characters)',
  'Enregistrer': 'Save',
  'Mot de passe enregistré.': 'Password saved.',
  'Mot de passe': 'Password',
  'E-mail du compte': 'Account email',
  'Compte club, recruteur ou média : e-mail et mot de passe. Accès pro partagé : mot de passe seul.': 'Club, scout or media account: email and password. Shared pro access: password only.',
  'Connexion…': 'Signing in…',
  'Réseau indisponible : vérifie ta connexion.': 'Network unavailable: check your connection.',
  'Erreur serveur': 'Server error',
  'Réponse inattendue du serveur.': 'Unexpected server response.',
  'Essentiel': 'Essential',
  'Performance': 'Performance',
  'Recruteur': 'Scout',
  'Médias': 'Media',
  'Pilote': 'Pilot',
  'Responsable du compte': 'Account owner',
  'Entraîneur': 'Coach',
  'Analyste': 'Analyst',
  'Dirigeant': 'Executive',
  'E-mail ou mot de passe incorrect': 'Wrong email or password',
  'E-mail ou mot de passe invalide': 'Invalid email or password',
  'Aucun abonnement actif pour ce compte': 'No active subscription for this account',
  'Trop de tentatives, réessaie dans quelques minutes': 'Too many attempts, try again in a few minutes',
  'Session expirée': 'Session expired',
  'Session expirée ou abonnement inactif': 'Session expired or subscription inactive',
  'Mot de passe : 10 caractères au moins': 'Password: at least 10 characters',
  'Connexion indisponible pour le moment': 'Sign-in unavailable for now',
};

const KEY = 'btn-lang';
export const LANGS = ['fr', 'ar', 'en'];
export let lang = 'fr';
export function initLang() {
  try {
    const q = new URLSearchParams(location.search).get('lang'), saved = localStorage.getItem(KEY);
    lang = LANGS.includes(q) ? q : (LANGS.includes(saved) ? saved : 'fr');
  } catch { lang = 'fr'; }
  return lang;
}
export function setLang(l) { lang = LANGS.includes(l) ? l : 'fr'; try { localStorage.setItem(KEY, lang); } catch {} }
export const t = s => (lang === 'ar' ? AR[s] : lang === 'en' ? EN[s] : null) || s;

// ---- Traduction des textes construits à la volée ----
// Modèles de i18n-ui.js : # = nombre, @ = code d'équipe, valeurs remises dans l'ordre.
const PREFIX = [['Trier par ', 'ترتيب حسب ', 'Sort by ']];
const NUM = /(?<![\d\p{L}])[-+−]?\d+(?:[.,]\d+)?|\d+(?:[.,]\d+)?/gu;
let codeRe = null;
export function setTeamCodes(codes) {
  const c = [...new Set(codes)].filter(x => x && /^[A-Z0-9]{2,5}$/.test(x)).sort((a, b) => b.length - a.length);
  codeRe = c.length ? new RegExp('(?<![\\p{L}\\d])(?:' + c.join('|') + ')(?![\\p{L}\\d])', 'gu') : null;
}
const exact = (s, l) => (l === 'ar' ? AR[s] : EN[s]) ?? UI[s]?.[l === 'ar' ? 0 : 1];
function templ(s, l) {
  const hit = exact(s, l); if (hit != null) return hit;
  for (const [fr, ar, en] of PREFIX) if (s.startsWith(fr)) { const r = s.slice(fr.length); return (l === 'ar' ? ar : en) + (templ(r, l) ?? r); }
  const vals = [], codes = [];
  let k = codeRe ? s.replace(codeRe, m => (codes.push(m), '@')) : s;
  k = k.replace(NUM, m => (vals.push(m), '#'));
  if (k === s || !/[#@]/.test(k)) return null;
  const tr = exact(k, l); if (tr == null) return null;
  let i = 0, j = 0;
  return tr.replace(/[#@]/g, c => c === '#' ? vals[i++] ?? '' : codes[j++] ?? '');
}
// Découpage en deux temps : séparateurs forts (· | ; — : /), puis parenthèses pour les morceaux encore inconnus.
const SEPS = [/(\s*[·|;—]\s*|\s+–\s+|\s*:\s+|\s+\/\s+)/, /(\s*[()]\s*)/];
function piece(s, l) {
  const [, a, core, z] = s.match(/^([\s.,;:·]*)([\s\S]*?)([\s.:…,]*)$/);
  if (!core || !/\p{L}/u.test(core)) return null;
  const zt = z.trimEnd(), r2 = zt ? templ(core + zt, l) : null; if (r2 != null) return a + r2 + z.slice(zt.length);
  const r = templ(core, l); return r == null ? null : a + r + z;
}
// Textes déjà traduits par t() au rendu : ne pas les retraduire (ex. 'Bilan' → 'Record', qui est aussi une clé française).
const done = {};
const isDone = (s, l) => (done[l] ??= new Set([...Object.values(l === 'ar' ? AR : EN), ...Object.values(UI).map(v => v[l === 'ar' ? 0 : 1])])).has(s.trim());
function split(s, l, level) {
  if (level >= SEPS.length) return null;
  const parts = s.split(SEPS[level]); if (parts.length < 2) return split(s, l, level + 1);
  let changed = false;
  const out = parts.map((p, i) => {
    if (i % 2) return /^\s+:\s+$/.test(p) ? ': ' : p;
    const r = piece(p, l) ?? split(p, l, level + 1); if (r == null) return p; changed = true; return r;
  });
  return changed ? out.join('') : null;
}
export function translateText(s, l = lang) {
  if (l === 'fr' || !s || !/\p{L}{2,}/u.test(s) || isDone(s, l)) return s;
  return piece(s, l) ?? split(s, l, 0) ?? s;
}
// Applique la langue à tout le document, y compris ce que les onglets ajoutent ensuite.
const ATTRS = ['placeholder', 'aria-label', 'title', 'data-tip', 'alt'];
const origText = new WeakMap(), origAttr = new WeakMap();
const SKIP = 'script,style,textarea,code,[data-no-tr],[contenteditable]';
function trNode(n) {
  const el = n.parentElement; if (!el || el.closest(SKIP)) return;
  const prev = origText.get(n);
  const src = prev && n.textContent === prev.out ? prev.src : n.textContent;
  const out = translateText(src);
  if (out !== src) { origText.set(n, {src, out}); if (n.textContent !== out) n.textContent = out; }
  else if (prev) { origText.delete(n); if (n.textContent !== src) n.textContent = src; }
}
function trEl(el) {
  if (el.closest(SKIP)) return;
  let o = origAttr.get(el); if (!o) origAttr.set(el, o = {});
  for (const a of ATTRS) {
    const v = el.getAttribute(a); if (v == null) continue;
    const src = o[a] && v === o[a].out ? o[a].src : v, out = translateText(src);
    o[a] = {src, out}; if (v !== out) el.setAttribute(a, out);
  }
  if ((el.tagName === 'INPUT' && (el.type === 'button' || el.type === 'submit'))) {
    const v = el.value, src = o.value && v === o.value.out ? o.value.src : v, out = translateText(src);
    o.value = {src, out}; if (v !== out) el.value = out;
  }
}
function walk(root) {
  if (root.nodeType === 3) return trNode(root);
  if (root.nodeType !== 1) return;
  trEl(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  while (w.nextNode()) { const n = w.currentNode; n.nodeType === 3 ? trNode(n) : trEl(n); }
}
let observer = null, busy = false;
export function translateDocument(root = document.body) {
  if (typeof MutationObserver === 'undefined' || !root) return;
  busy = true; try { walk(root); } finally { busy = false; }
  if (observer) return;
  observer = new MutationObserver(list => {
    if (busy) return; busy = true;
    try {
      for (const m of list) {
        if (m.type === 'characterData') trNode(m.target);
        else if (m.type === 'attributes') trEl(m.target);
        else m.addedNodes.forEach(walk);
      }
    } finally { busy = false; observer.takeRecords(); }
  });
  observer.observe(root, {childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS});
}
// Texte propre à chaque langue : L({fr, ar, en}), le français en repli.
export const L = o => o[lang] ?? o.fr;
// Dates : chiffres latins (usage courant en Tunisie) dans toutes les langues.
export const locale = () => ({ar: 'ar-TN-u-nu-latn', en: 'en-GB'})[lang] ?? 'fr-FR';
