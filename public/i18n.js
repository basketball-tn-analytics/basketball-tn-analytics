// Espace public en trois langues : français (référence), arabe et anglais. t() renvoie le texte français
// tel quel quand aucune traduction n'existe, donc un écran non traduit reste lisible.
// Pour tout nouveau texte public : ajouter l'entrée dans AR et dans EN.
export const AR = {
  'Homme du match': 'رجل المباراة',
  // En-têtes visuels
  'victoires de suite': 'انتصارات متتالية', 'Meilleure attaque': 'أفضل هجوم', 'Meilleure défense': 'أفضل دفاع', 'Rang': 'المركز', 'Bilan': 'الحصيلة', 'PTS marqués': 'النقاط المسجّلة', 'PTS encaissés': 'النقاط المقبولة', 'Différentiel': 'الفارق', 'Meilleur marqueur de l’équipe': 'أفضل مسجّل في الفريق', 'Top 10 marqueurs': 'أفضل 10 مسجّلين', 'Double-double': 'دبل-دبل', 'Record': 'الرقم القياسي', 'Terminé': 'انتهت',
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
  'Administration': 'الإدارة', 'Fiche du club': 'بطاقة النادي', 'Fiche du joueur': 'بطاقة اللاعب', 'Ville': 'المدينة', 'Fondation': 'التأسيس', 'Salle': 'القاعة', 'Couleurs': 'الألوان',
  'Site officiel': 'الموقع الرسمي', 'Wikipédia': 'ويكيبيديا', 'Logo': 'شعار', 'Poste': 'المركز', 'Taille': 'الطول', 'Poids': 'الوزن', 'Naissance': 'الولادة',
  'Nationalité': 'الجنسية', 'Main': 'اليد', 'droitier': 'أيمن', 'gaucher': 'أعسر', 'ans': 'سنة', 'Sources': 'المصادر',
  'Transferts': 'الانتقالات', 'International': 'دولي', 'Palmarès': 'الألقاب', 'Carrière': 'المسيرة', 'Autres faits': 'معلومات أخرى',
};

export const EN = {
  'Homme du match': 'Player of the game',
  // En-têtes visuels
  'victoires de suite': 'wins in a row', 'Meilleure attaque': 'Best offense', 'Meilleure défense': 'Best defense', 'Rang': 'Rank', 'Bilan': 'Record', 'PTS marqués': 'PTS scored', 'PTS encaissés': 'PTS allowed', 'Différentiel': 'Differential', 'Meilleur marqueur de l’équipe': 'Team top scorer', 'Top 10 marqueurs': 'Top 10 scorers', 'Double-double': 'Double-double', 'Record': 'Season high', 'Terminé': 'Final',
  // Navigation et en-tête
  'La journée': 'Matchday', 'Classement': 'Standings', 'Stats': 'Stats', 'Leaders': 'Leaders', 'Joueurs': 'Players',
  'Équipes': 'Teams', 'Matchs': 'Games', 'Scouting': 'Scouting', 'Coaching': 'Coaching', 'Impact collectif': 'Team impact',
  'Lexique': 'Glossary', 'Méthode': 'Methodology', 'Accès public': 'Public access', 'Espace pro': 'Pro area', 'Déconnexion': 'Log out',
  'Validation joueurs': 'Player validation', 'Fans': 'Fans', 'Espace fans': 'Fan zone',
  'Vote pour le MVP de chaque match et l’équipe type de la journée, pronostique les prochains matchs.': 'Vote for each game’s MVP and the team of the matchday, and predict upcoming games.', 'Voter →': 'Vote →', 'Aller au contenu': 'Skip to content',
  // Filtres
  'Saison': 'Season', 'Compétition': 'Competition', 'Phase': 'Phase', 'Journée': 'Matchday', 'Équipe': 'Team',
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
  'Projection de fin de phase régulière': 'Regular season projection', 'V actuelles': 'Current W', 'Restants': 'Left', 'V projetées': 'Projected W', 'Top 4': 'Top 4', '1er': '1st',
  // Espace pro et connexion
  'Se connecter à l’espace pro': 'Log in to the pro area', 'Retour aux stats publiques': 'Back to public stats',
  'Accéder à l’espace pro': 'Enter the pro area', 'Mot de passe de l\'espace': 'Password',
  // Fiches joueurs et équipes
  'Administration': 'Admin', 'Fiche du club': 'Club profile', 'Fiche du joueur': 'Player profile', 'Ville': 'City', 'Fondation': 'Founded', 'Salle': 'Arena', 'Couleurs': 'Colours',
  'Site officiel': 'Official website', 'Wikipédia': 'Wikipedia', 'Logo': 'Logo', 'Poste': 'Position', 'Taille': 'Height', 'Poids': 'Weight', 'Naissance': 'Born',
  'Nationalité': 'Nationality', 'Main': 'Hand', 'droitier': 'right-handed', 'gaucher': 'left-handed', 'ans': 'years old', 'Sources': 'Sources',
  'Transferts': 'Transfers', 'International': 'International', 'Palmarès': 'Honours', 'Carrière': 'Career', 'Autres faits': 'Other facts',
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
// Texte propre à chaque langue : L({fr, ar, en}), le français en repli.
export const L = o => o[lang] ?? o.fr;
// Dates : chiffres latins (usage courant en Tunisie) dans toutes les langues.
export const locale = () => ({ar: 'ar-TN-u-nu-latn', en: 'en-GB'})[lang] ?? 'fr-FR';
