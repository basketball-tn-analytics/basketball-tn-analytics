// Version arabe de l'espace public. Le français reste la langue de référence : t() renvoie le texte
// français tel quel quand aucune traduction n'existe, donc un écran non traduit reste lisible.
export const AR = {
  // Navigation et en-tête
  'La journée': 'الجولة', 'Classement': 'الترتيب', 'Stats': 'الإحصائيات', 'Leaders': 'المتصدرون', 'Joueurs': 'اللاعبون',
  'Équipes': 'الفرق', 'Matchs': 'المباريات', 'Scouting': 'تحليل المنافس', 'Coaching': 'التدريب', 'Impact collectif': 'التأثير الجماعي',
  'Lexique': 'المعجم', 'Méthode': 'المنهجية', 'Accès public': 'دخول عام', 'Espace pro': 'الفضاء المهني', 'Déconnexion': 'خروج',
  'Validation joueurs': 'التحقق من اللاعبين', 'Fans': 'المشجعون', 'Espace fans': 'فضاء المشجعين',
  'Vote pour le MVP de chaque match et l’équipe type de la journée, pronostique les prochains matchs.': 'صوّت لأفضل لاعب في كل مباراة ولتشكيلة الجولة، وتوقّع نتائج المباريات القادمة.', 'Voter →': 'صوّت ←', 'Aller au contenu': 'الانتقال إلى المحتوى',
  // Filtres
  'Saison': 'الموسم', 'Compétition': 'المسابقة', 'Phase': 'المرحلة', 'Journée': 'الجولة', 'Équipe': 'الفريق',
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
  'Projection de fin de phase régulière': 'توقّعات نهاية المرحلة العادية', 'V actuelles': 'الانتصارات الحالية', 'Restants': 'المتبقية', 'V projetées': 'الانتصارات المتوقعة', 'Top 4': 'المربع الذهبي', '1er': 'الأول',
  // Espace pro et connexion
  'Se connecter à l’espace pro': 'الدخول إلى الفضاء المهني', 'Retour aux stats publiques': 'العودة إلى الإحصائيات العامة',
  'Accéder à l’espace pro': 'الدخول إلى الفضاء المهني', 'Mot de passe de l\'espace': 'كلمة المرور',
  // Fiches joueurs et équipes
  'Fiche du club': 'بطاقة النادي', 'Fiche du joueur': 'بطاقة اللاعب', 'Ville': 'المدينة', 'Fondation': 'التأسيس', 'Salle': 'القاعة', 'Couleurs': 'الألوان',
  'Site officiel': 'الموقع الرسمي', 'Wikipédia': 'ويكيبيديا', 'Logo': 'شعار', 'Poste': 'المركز', 'Taille': 'الطول', 'Poids': 'الوزن', 'Naissance': 'الولادة',
  'Nationalité': 'الجنسية', 'Main': 'اليد', 'droitier': 'أيمن', 'gaucher': 'أعسر', 'ans': 'سنة', 'Sources': 'المصادر',
  'Transferts': 'الانتقالات', 'International': 'دولي', 'Palmarès': 'الألقاب', 'Carrière': 'المسيرة', 'Autres faits': 'معلومات أخرى',
};

const KEY = 'btn-lang';
export let lang = 'fr';
export function initLang() {
  try {
    const q = new URLSearchParams(location.search).get('lang');
    lang = q === 'ar' || q === 'fr' ? q : (localStorage.getItem(KEY) === 'ar' ? 'ar' : 'fr');
  } catch { lang = 'fr'; }
  return lang;
}
export function setLang(l) { lang = l === 'ar' ? 'ar' : 'fr'; try { localStorage.setItem(KEY, lang); } catch {} }
export const t = s => (lang === 'ar' && AR[s]) || s;
// Dates : chiffres latins (usage courant en Tunisie) dans les deux langues.
export const locale = () => lang === 'ar' ? 'ar-TN-u-nu-latn' : 'fr-FR';
