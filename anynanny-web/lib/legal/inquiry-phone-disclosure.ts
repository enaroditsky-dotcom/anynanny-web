/**
 * Contact-phone disclosure for Privacy Policy 1.3.
 * The sitter personal area shows SITTER_PHONE_DISCLOSURE_COPY in this build.
 * INQUIRY_PHONE_DISCLOSURE_POLICY_TEXT is added to section 11 only when
 * version 1.3 is in force. Publication is PRIVACY_POLICY_V13_RELEASE.published
 * together with a publication date. That switch does not rewrite stored
 * acceptance rows. Apply both inquiry migrations in the same production
 * release as that publication.
 * A parent who submits can read and copy profiles.phone before the sitter
 * answers. Cancellation, decline, and expiry stop later retrieval. A number
 * already shown cannot be recalled.
 *
 * SITTER_PHONE_DISCLOSURE_COPY and INQUIRY_PHONE_DISCLOSURE_POLICY_TEXT are
 * the published Privacy Policy 1.3 wording. Do not edit them. The 1.4
 * strings are shown only when version 1.4 is in force.
 */
export const SITTER_PHONE_DISCLOSURE_COPY =
  "מספר הטלפון ליצירת קשר נמסר להורה מיד אחרי שהוא שולח פניית היכרות או בקשת משמרת. עד אז ההורה רואה מספר ממוסך. ביטול, דחייה או פקיעה מפסיקים מסירה נוספת. מספר שכבר הוצג נשאר אצל ההורה, ואי אפשר להפוך אותו לסודי שוב. מספרים לתשלום ב־Bit או ב־PayBox אינם מוצגים כאן.";

/**
 * Sitter notice for published Privacy Policy 1.4. Shown only while 1.4 is in force.
 * Phone delivery stays limited to an inquiry or a booking request.
 */
export const SITTER_PHONE_DISCLOSURE_COPY_V14 =
  "מספר הטלפון ליצירת קשר נמסר להורה מיד אחרי שהוא שולח פניית היכרות או בקשת משמרת. עד אז ההורה רואה מספר ממוסך. פנייה לכל הבייביסיטריות שעונות לחיפוש אינה מוסרת את המספר, גם אם נכללת בנמענות וגם אם השבת שאת מעוניינת. השבה כזו אינה אישור משמרת ואינה התחייבות. ביטול, דחייה או פקיעה מפסיקים מסירה נוספת. מספר שכבר הוצג נשאר אצל ההורה, ואי אפשר להפוך אותו לסודי שוב. מספרים לתשלום ב־Bit או ב־PayBox אינם מוצגים כאן.";

/**
 * Required before Privacy Policy 1.3 is published. Version 1.2 describes chat
 * only inside a booking. An introductory inquiry stores a conversation with
 * no booking, visible only to that parent and sitter.
 * Shown with the 1.3 phone paragraph, and only while 1.3 is in force.
 */
export const INQUIRY_MESSAGE_POLICY_TEXT =
  "פניית היכרות פותחת שיחה בין ההורה לבייביסיטר גם בלי הזמנה. נוסח הפנייה נשמר כהודעה הראשונה, והודעות ההמשך נשמרות גם הן. התוכן גלוי רק לשני המשתתפים באותה פנייה. דחייה, ביטול או פקיעה עוצרים הודעות חדשות, וההיסטוריה נשארת אצל שני המשתתפים כל עוד אין חסימה או השעיית חשבון. חסימה או השעיה עוצרות את הגישה. שיחה שנוצרה במסגרת הזמנה נשארת נפרדת. מספרי Bit, PayBox ופרטי בנק אינם נכללים בשיחה הזו.";

/** Published section 11 paragraph for Privacy Policy 1.3. Do not edit. */
export const INQUIRY_PHONE_DISCLOSURE_POLICY_TEXT =
  "מספר הטלפון ליצירת קשר של בייביסיטר, ככל שנשמר בפרופיל, מוצג להורה מחובר כמספר ממוסך בחיפוש ובפרופיל. המספר המלא נמסר רק לאותו הורה, ורק אחרי שנשמרה בקשה מאומתת בינו לבין אותה בייביסיטר: פניית היכרות שנשלחה בהצלחה, או בקשת משמרת במצב ממתין. אין צורך באישור הבייביסיטרית כדי שהמסירה הראשונה תתקיים. פנייה שנדחתה, בוטלה או פגה, ובקשת משמרת שאינה עוד ממתנה או מאושרת, מפסיקות מסירה נוספת, אלא אם בקשה מזכה אחרת עדיין קיימת. מספר שכבר הוצג להורה אינו נמחק מהמכשיר שלו. חסימה או השעיית חשבון עוצרות מסירה. החיפוש הציבורי ממשיך להחזיר מספר ממוסך בלבד. מספרי Bit, PayBox ופרטי בנק אינם נמסרים במסלול הזה.";

/**
 * Section 11 paragraph for published Privacy Policy 1.4.
 * Injected into the policy only while version 1.4 is in force.
 * Phone delivery stays limited to an inquiry or a booking request.
 */
export const INQUIRY_PHONE_DISCLOSURE_POLICY_TEXT_V14 =
  "מספר הטלפון ליצירת קשר של בייביסיטר, ככל שנשמר בפרופיל, מוצג להורה מחובר כמספר ממוסך בחיפוש ובפרופיל. המספר המלא נמסר רק לאותו הורה, ורק אחרי שנשמרה בקשה מאומתת בינו לבין אותה בייביסיטר: פניית היכרות שנשלחה בהצלחה, או בקשת משמרת במצב ממתין. אין צורך באישור הבייביסיטרית כדי שהמסירה הראשונה תתקיים. פנייה שנדחתה, בוטלה או פגה, ובקשת משמרת שאינה עוד ממתנה או מאושרת, מפסיקות מסירה נוספת, אלא אם בקשה מזכה אחרת עדיין קיימת. מספר שכבר הוצג להורה אינו נמחק מהמכשיר שלו. חסימה או השעיית חשבון עוצרות מסירה. החיפוש הציבורי ממשיך להחזיר מספר ממוסך בלבד. מספרי Bit, PayBox ופרטי בנק אינם נמסרים במסלול הזה. הורה יכול גם לשלוח פנייה לכל הבייביסיטריות שעונות לתנאי החיפוש שהזין. שליחת פנייה כזו אינה מוסרת מספר טלפון. תשובה חיובית של בייביסיטרית לפנייה כזו גם היא אינה מוסרת מספר טלפון, גם כאשר נכללה בפועל בנמענות. תשובה חיובית אינה אישור משמרת ואינה התחייבות: היא אינה יוצרת משמרת, אינה שומרת מקום ביומן, ואינה מוסרת כתובת או פרטי ילדים. מספר הטלפון המלא נמסר רק בפניית היכרות או בבקשת משמרת, לפי הכללים שלמעלה.";
