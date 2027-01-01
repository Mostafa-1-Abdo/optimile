/* OptiMile presentation-only localization. Backend identifiers, CSV/JSON,
   numbers and clock times retain their canonical values in either language. */
(() => {
  "use strict";
  const entries = `
Settings|الإعدادات
Close|إغلاق
Your workspace, your preferences.|مساحة عملك، بتفضيلاتك.
Language|اللغة
Choose the display language.|اختر لغة العرض.
Choose light or dark mode.|اختر الوضع الفاتح أو الداكن.
Light|فاتح
Dark|داكن
Desktop layout|تخطيط سطح المكتب
Choose which side leads the workspace.|اختر ترتيب مساحة العمل.
Map first|الخريطة أولاً
Controls first|التحكم أولاً
Install OptiMile|تثبيت OptiMile
Keep the workspace accessible on this device.|احتفظ بمساحة العمل على هذا الجهاز.

Route map|خريطة المسار
View delivery|عرض التوصيلة
Completed stops|النقاط المكتملة
No pending deliveries|لا توجد توصيلات متبقية
Last checkpoint|آخر نقطة مسجلة
Clock time when the last selected vehicle finishes|الوقت المتوقع لانتهاء آخر مركبة محددة
Last estimated delivery checkpoint; not a measured arrival.|توقيت آخر نقطة توصيل تقديري وليس توقيت وصول فعلي.
Cancel this delivery? Its parcel stays aboard.|هل تلغي هذه التوصيلة؟ سيظل طردها داخل المركبة.
Available vehicles|المركبات المتاحة
Vehicles used|المركبات المستخدمة
Pilot limit: 6 vehicles.|الحد التجريبي: 6 مركبات.
Start fleet dispatch|بدء توزيع الأسطول
Save full dispatch|حفظ التوزيع الكامل
Export all CSV|تصدير الكل CSV
Export all JSON|تصدير الكل JSON
Deliveries|التوصيلات
Fleet status|حالة الأسطول
Dispatch|التوزيع
All statuses|كل الحالات
No matching deliveries.|لا توجد توصيلات مطابقة.
Share location|مشاركة الموقع
Location privacy|خصوصية الموقع
GPS replanning is available only in local or private dispatches.|إعادة التخطيط باستخدام GPS متاحة فقط في جلسات محلية أو خاصة.
Dispatch changed. Refresh before replanning.|تم تحديث التوزيع. حدّث الحالة قبل إعادة التخطيط.
Wait before replanning again.|انتظر قبل إعادة التخطيط مرة أخرى.
Ask dispatch to refresh traffic before replanning this vehicle.|اطلب من مسؤول التوزيع تحديث المرور قبل إعادة تخطيط هذه المركبة.
Send your current location to replan this vehicle?|هل ترسل موقعك الحالي لإعادة تخطيط هذه المركبة؟
GPS navigation stays on this device. Public demos do not accept real GPS replanning or sharing. In a private or local dispatch, GPS replanning sends one fresh fix only when requested or explicitly enabled. Online map tiles reveal the viewport to OpenStreetMap; choose Offline to avoid tile requests. Stop safely before interacting.|يبقى التنقل باستخدام GPS على هذا الجهاز. لا تقبل العروض العامة إعادة تخطيط أو مشاركة GPS الحقيقية. في جلسة خاصة أو محلية، ترسل إعادة التخطيط موقعًا حديثًا فقط عند طلبها أو تمكينها صراحةً. ترسل خريطة الإنترنت المنطقة المعروضة إلى OpenStreetMap؛ اختر دون اتصال لتجنب طلب البلاطات. توقف بأمان قبل التفاعل.
Location sharing is optional. Your dispatcher sees only the latest shared position. No position history is stored. Public demos share fictional positions only.|مشاركة الموقع اختيارية. يرى مسؤول التوزيع أحدث موقع مشترك فقط. لا يتم حفظ سجل المواقع. تشارك العروض العامة مواقع افتراضية فقط.
Open the private driver link, press Start GPS and grant permission. The driver map follows the phone and trims the active road leg as you move. Confirm each delivery manually. In a private or local session, explicitly request replanning from GPS when needed. This sends one fresh location to the server. Use GPS safely; public demos do not accept real GPS replanning or sharing.|افتح رابط السائق الخاص واضغط تشغيل GPS وامنح الإذن. تتبع الخريطة هاتفك وتختصر المسار الحالي أثناء الحركة. أكّد كل توصيل يدويًا. في جلسة خاصة أو محلية اطلب إعادة التخطيط من GPS عند الحاجة. يرسل ذلك موقعًا حديثًا واحدًا إلى الخادم. استخدم GPS بأمان؛ العروض العامة لا تقبل إعادة تخطيط أو مشاركة GPS الحقيقية.
Select a vehicle to manage its deliveries.|اختر مركبة لإدارة توصيلاتها.
Saved dispatch opened offline. Delivery updates need a connection.|تم فتح التوزيع المحفوظ دون اتصال. تحديثات التوصيل تتطلب اتصالًا.
Select a vehicle to manage its deliveries or use GPS.|اختر مركبة لإدارة توصيلاتها أو استخدام GPS.
Driver link ready.|رابط السائق جاهز.
Dispatch active|التوزيع نشط
Driver links & tracking|روابط السائقين والتتبع
Fleet & deliveries|الأسطول والتوصيلات
Free capacity|السعة المتاحة
Share a private route link with each driver.|شارك رابط المسار الخاص مع كل سائق.
Location sharing|مشاركة الموقع
Share your position with your dispatcher.|شارك موقعك مع مسؤول التوزيع.
Start demo tracking|بدء التتبع التجريبي
Upcoming stops|نقاط التوصيل القادمة
Driver help|مساعدة السائق
Follow the assigned delivery order. Confirm each stop after delivery. Position sharing is optional. Stop safely before interacting with the screen.|اتبع ترتيب التوصيل المحدد. أكّد كل نقطة بعد التوصيل. مشاركة الموقع اختيارية. توقف بأمان قبل استخدام الشاشة.
Cairo pilot · Travel estimates|نطاق القاهرة التجريبي · أزمنة تقديرية
Sampled live traffic|حركة المرور المباشرة (عينات)
Previous traffic estimate|تقدير المرور السابق
Original delivery plan restored.|تمت استعادة خطة التوصيل الأصلية.
Off: estimated arrivals only.|إيقاف: مواعيد وصول تقديرية فقط.
On: respect delivery windows.|تشغيل: الالتزام بمواعيد التوصيل.
Leave blank for automatic capacity.|اتركه فارغًا للسعة التلقائية.
Public demo · fictional deliveries only.|عرض عام تجريبي · توصيلات افتراضية فقط.
GPS off|GPS متوقف
After starting dispatch, open Driver links & tracking. Create and privately send one link per vehicle. Drivers see only their own route, confirm stops and choose whether to share a location. Demo locations are fictional. Real GPS sharing requires a private deployment and driver consent. Links can be revoked or renewed.|بعد بدء التوزيع افتح روابط السائقين والتتبع. أنشئ رابطًا خاصًا لكل مركبة وأرسله للسائق. يرى كل سائق مساره فقط ويؤكد النقاط ويختار مشاركة موقعه. المواقع التجريبية افتراضية. تتطلب مشاركة GPS الحقيقية نشرًا خاصًا وموافقة السائق. يمكن إلغاء الروابط أو تجديدها.
Demo dispatch|توزيع تجريبي
Manage deliveries and track your fleet.|أدر عمليات التوصيل وتابع أسطولك.
Saved for offline use.|تم الحفظ للاستخدام دون اتصال.
Starting dispatch…|بدء التوزيع…
Offline map ready|خريطة دون اتصال جاهزة
Offline map unavailable|خريطة دون اتصال غير متاحة
Preparing offline map…|جارٍ تجهيز الخريطة دون اتصال…
GPS & privacy|GPS والخصوصية
Online map unavailable · showing Cairo map.|الخريطة عبر الإنترنت غير متاحة · عرض خريطة القاهرة.
Share your latest position with your dispatcher. Stop sharing at any time.|شارك أحدث موقع لك مع مسؤول التوزيع. يمكنك إيقاف المشاركة في أي وقت.
The public demo uses fictional positions only. GPS requires a secure connection and a private deployment with sharing enabled. No position history is stored. Street map tiles reveal the map viewport to OpenStreetMap; choose Offline to avoid tile requests. Stop safely before interacting.|يستخدم العرض العام مواقع افتراضية فقط. يتطلب GPS اتصالًا آمنًا ونشرًا خاصًا يتيح المشاركة. لا يُحفظ سجل المواقع. ترسل خريطة الشوارع المنطقة المعروضة إلى OpenStreetMap؛ اختر دون اتصال لتجنب طلب البلاطات. توقف في مكان آمن قبل استخدام الشاشة.
Private vehicle link · reopen the invitation after a reload.|رابط خاص بالمركبة · افتح الدعوة مرة أخرى بعد إعادة التحميل.
Driver Mode & Fleet Tracking|وضع السائق وتتبع الأسطول
Driver Mode|وضع السائق
Your delivery route|مسار توصيلك
Open a driver invitation from your dispatcher.|افتح دعوة السائق من مسؤول التوزيع.
Open a valid driver link.|افتح رابط سائق صالحًا.
Create a private driver link for each vehicle. Shared positions disappear automatically when tracking stops.|أنشئ رابطًا خاصًا لكل مركبة. تختفي المواقع المشتركة تلقائيًا عند إيقاف التتبع.
Assigned driver links|روابط السائقين المخصصة
Private driver link|رابط السائق الخاص
Create driver link|إنشاء رابط السائق
Rotate driver link|تجديد رابط السائق
Replace link|استبدال الرابط
Replacing link…|جارٍ استبدال الرابط…
Show link|إظهار الرابط
Replace the link and disconnect the previous invitation.|استبدل الرابط وأوقف الدعوة السابقة.
Create a private driver link|إنشاء رابط خاص للسائق
Replace this driver link? The previous link will stop working.|هل تريد استبدال رابط السائق؟ سيتوقف الرابط السابق عن العمل.
Hide and show links in this tab without disconnecting a driver. If you reload, use the original shared link or replace it.|أخفِ الروابط وأظهرها في علامة التبويب نفسها دون قطع اتصال السائق. عند إعادة التحميل استخدم الرابط الأصلي أو استبدله.
Creating link…|جارٍ إنشاء الرابط…
Renewing link…|جارٍ تجديد الرابط…
Revoking link…|جارٍ إلغاء الرابط…
Revoke link|إلغاء الرابط
No driver link|لا يوجد رابط للسائق
Driver connected|السائق متصل
Waiting for driver|في انتظار السائق
Copy link|نسخ الرابط
Copied|تم النسخ
Hide link|إخفاء الرابط
Open to manage driver links.|افتح لإدارة روابط السائقين.
Driver link ready. Share it privately with the assigned driver.|رابط السائق جاهز. شاركه على نحو خاص مع السائق المخصص.
Driver link copied.|تم نسخ رابط السائق.
Copy the selected private driver link.|انسخ رابط السائق الخاص المحدد.
Rotate this driver link? The previous link will stop working.|تجديد رابط السائق؟ سيتوقف الرابط السابق عن العمل.
Revoke this driver link and clear its shared position?|إلغاء رابط السائق وحذف موقعه المشترك؟
Driver link revoked.|تم إلغاء رابط السائق.
GPS sharing available with driver consent.|مشاركة الموقع متاحة بموافقة السائق.
Fictional tracking only in this demo.|التتبع في هذا العرض بالبيانات الافتراضية فقط.
Appearance|المظهر
Complete next delivery|إكمال التوصيل التالي
Remaining route|المسار المتبقي
Your assigned delivery route|مسار التوصيل المخصص لك
Offline Cairo map geometry · no external map tile requests.|خريطة القاهرة المحلية · دون طلب خرائط خارجية.
Share vehicle position|مشاركة موقع المركبة
Your dispatcher can see your latest shared position only while you choose to share. Turning it off removes the position. No position history is stored.|يمكن لمسؤول التوزيع رؤية آخر موقع تشاركه فقط أثناء تفعيل المشاركة. يؤدي إيقافها إلى إزالة الموقع، ولا يُحتفظ بسجل المواقع.
Not sharing|المشاركة متوقفة
Sharing fictional demo position|مشاركة موقع افتراضي للتجربة
Sharing GPS position|مشاركة موقع GPS
Waiting for an accurate GPS fix|في انتظار إشارة GPS دقيقة
Start simulated tracking|بدء تتبع افتراضي
Start GPS sharing|بدء مشاركة GPS
Stop sharing|إيقاف المشاركة
The public demo uses fictional positions only. GPS requires a secure connection and a private deployment with sharing enabled. Do not use while driving; stop safely before interacting.|العرض العام يستخدم مواقع افتراضية فقط. يحتاج GPS إلى اتصال آمن ونشر خاص مع تفعيل المشاركة. لا تستخدمه أثناء القيادة؛ توقف بأمان أولًا.
Delivery sequence|ترتيب عمليات التوصيل
Pilot · online session · link is private to this vehicle. Reopen the original invitation if this page reloads.|نسخة تجريبية · جلسة عبر الإنترنت · الرابط خاص بالمركبة. أعد فتح الدعوة الأصلية عند إعادة تحميل الصفحة.
All deliveries complete|تم إكمال جميع عمليات التوصيل
Connected to dispatch.|متصل بجلسة التوزيع.
Driver request failed.|تعذر تنفيذ طلب السائق.
Offline · live sync paused.|غير متصل · المزامنة المباشرة متوقفة.
GPS requires a secure connection.|يتطلب GPS اتصالًا آمنًا.
GPS permission denied or location unavailable.|رُفض إذن GPS أو الموقع غير متاح.
Confirm completion of the current next delivery?|هل تؤكد إكمال التوصيل التالي؟
Confirm delivery|تأكيد التسليم
Delivery ID|معرّف التوصيلة
Route changed. Check the updated next delivery.|تم تغيير المسار. راجع التوصيلة التالية المحدّثة.
Vehicle is not part of this dispatch.|المركبة غير موجودة في جلسة التوزيع.
Driver link expired or was revoked. Ask dispatch for a new link.|انتهت صلاحية رابط السائق أو أُلغي. اطلب رابطًا جديدًا.
Driver link unavailable|رابط السائق غير متاح
Connection unavailable|الاتصال غير متاح
Connecting to dispatch|جارٍ الاتصال بالتوصيل
Opening your assigned delivery route…|جارٍ فتح مسار التوصيل المخصص لك…
Retry connection|إعادة الاتصال
Could not connect to dispatch. Try again when you are online.|تعذر الاتصال بالتوصيل. أعد المحاولة عند الاتصال بالإنترنت.
Connect to the internet to open this driver link.|اتصل بالإنترنت لفتح رابط السائق.
Open your driver link|افتح رابط السائق
Open the private invitation from your dispatcher.|افتح الدعوة الخاصة التي أرسلها مسؤول التوصيل.
Wait before sending another position.|انتظر قبل إرسال موقع آخر.
Real-location sharing is disabled. Use the fictional demo instead.|مشاركة الموقع الحقيقي غير متاحة. استخدم التجربة الافتراضية.
Start sharing GPS explicitly on the driver device.|فعّل مشاركة GPS صراحة من جهاز السائق.
GPS position must be inside the supported Cairo area.|يجب أن يكون موقع GPS داخل نطاق القاهرة المدعوم.
Start the fictional tracking simulation first.|ابدأ محاكاة التتبع الافتراضي أولًا.
No remaining route.|لا يوجد مسار متبقٍ.
Dispatch changed. Refresh the next stop before completing it.|تم تغيير التوزيع. حدّث نقطة التوصيل التالية قبل إكمالها.
Only your own current next stop can be completed.|يمكنك إكمال نقطة التوصيل التالية الخاصة بك فقط.
This vehicle has no remaining deliveries.|لا توجد عمليات توصيل متبقية لهذه المركبة.
All deliveries have been completed.|اكتملت جميع عمليات التوصيل.
GPS|GPS
OptiMile | Dispatch Intelligence|OptiMile — إدارة التوصيل
OptiMile home|الصفحة الرئيسية لـ OptiMile
Main navigation|القائمة الرئيسية
Plan|التخطيط
Saved routes|المسارات المحفوظة
Help|مساعدة
Toggle appearance|تغيير المظهر
Toggle light and dark appearance|التبديل بين الوضع الفاتح والداكن
Switch to light mode|التبديل إلى الوضع الفاتح
Switch to dark mode|التبديل إلى الوضع الداكن
Plan deliveries|تخطيط عمليات التوصيل
Choose stops and prepare your fleet.|اختر نقاط التوصيل وجهّز أسطولك.
Public demo · use fictional stops only. Do not enter customer addresses.|نسخة تجريبية عامة · استخدم نقاطًا افتراضية فقط، ولا تُدخل عناوين العملاء.
Ready to plan|جاهز للتخطيط
Delivery source|مصدر بيانات التوصيل
Demo|مثال تجريبي
Import CSV|استيراد CSV
On map|على الخريطة
Delivery route|مسار التوصيل
Loading routes…|جارٍ تحميل المسارات…
Delivery stops CSV|ملف CSV لنقاط التوصيل
Try sample CSV|جرّب ملف CSV نموذجيًا
Up to 100 stops|حتى 100 نقطة
Depot latitude|خط عرض المستودع
Depot longitude|خط طول المستودع
Departure date|تاريخ الانطلاق
Departure time|وقت الانطلاق
Use delivery locations inside central Cairo.|استخدم مواقع توصيل داخل وسط القاهرة.
Add delivery locations|إضافة مواقع التوصيل
Place a depot, then click streets to add delivery stops.|حدّد المستودع، ثم اضغط على الشوارع لإضافة نقاط التوصيل.
No depot or stops yet|لم تُحدد نقطة مستودع أو توصيل بعد
Place depot|تحديد المستودع
Add stop|إضافة نقطة
Fleet|الأسطول
Decrease vehicle count|تقليل عدد المركبات
Vehicle count|عدد المركبات
Increase vehicle count|زيادة عدد المركبات
Vehicle capacity|سعة المركبة
Capacity / vehicle (litres)|السعة لكل مركبة (لتر)
Automatic|تلقائية
Leave blank to estimate capacity automatically from parcel volumes.|اترك الحقل فارغًا لتقدير السعة تلقائيًا من أحجام الطرود.
Different vehicle capacities|سعات مختلفة للمركبات
Enforce delivery time windows|الالتزام بالنوافذ الزمنية للتوصيل
On: start service in window; wait if early.|مفعّل: يبدأ التسليم داخل النافذة؛ الانتظار مسموح.
Off: arrival estimates only.|غير مفعّل: تقديرات الوصول فقط.
Optimize routes|تحسين المسارات
Dispatch controls|أدوات إدارة التوصيل
Simulation in progress|المحاكاة قيد التشغيل
Confirm each delivery manually. Optional GPS follows the selected vehicle on this device.|أكد كل عملية توصيل يدويًا. يتيح لك GPS الاختياري تتبّع المركبة المحددة على هذا الجهاز.
GPS navigation|ملاحة GPS
Start a dispatch, select your vehicle, then press Start GPS and allow location access. The map follows your phone and trims the active road leg as you move. Confirm each delivery manually. If you leave the route, use Replan from GPS or enable automatic GPS replanning. Replanning sends one fresh location to the server and changes the selected vehicle origin, not its delivery history. A connection and the supported Cairo road network are required. Keep the app visible and use it safely.|ابدأ عملية التوصيل واختر المركبة ثم اضغط تشغيل GPS واسمح بالوصول للموقع. تتبع الخريطة هاتفك وتختصر الجزء الحالي من المسار أثناء الحركة. أكد كل عملية توصيل يدويًا. إذا خرجت من المسار، أعد التخطيط من موقع GPS أو فعّل إعادة التخطيط تلقائيًا. ترسل إعادة التخطيط موقعًا حديثًا واحدًا للخادم وتغيّر نقطة انطلاق المركبة المحددة دون تعديل سجل التوصيل. يلزم اتصال بالإنترنت وشبكة طرق القاهرة المدعومة. أبق التطبيق ظاهرًا واستخدمه بأمان.
GPS is off. Enable it to follow this vehicle.|الملاحة متوقفة. فعّلها لمتابعة هذه المركبة.
Start GPS|تشغيل GPS
Stop GPS|إيقاف GPS
Following position|متابعة الموقع
Center on position|الانتقال إلى موقعي
Waiting for a fresh GPS position…|في انتظار تحديث موقع GPS…
On route · estimated progress|على المسار · تقدم تقديري
Off route · replan from GPS or return to the route.|خارج المسار · أعد التخطيط من موقع GPS أو عُد إلى المسار.
Replan from GPS|إعادة التخطيط من موقعي
Automatic GPS replanning|إعادة التخطيط تلقائيًا من GPS
Send a fresh position only when replanning; off by default.|يُرسل موقع حديث عند إعادة التخطيط فقط؛ غير مفعّل افتراضيًا.
Remaining deliveries replanned from your GPS location.|تمت إعادة تخطيط التوصيلات المتبقية من موقعك الحالي.
GPS position must be fresh and within the supported Cairo area.|يجب أن يكون موقع GPS حديثًا وداخل منطقة القاهرة المدعومة.
GPS accuracy is too low · progress held.|دقة الموقع منخفضة · تم تثبيت التقدم.
GPS signal is stale · progress held.|إشارة GPS قديمة · تم تثبيت التقدم.
Location permission denied. Enable it in your browser to try again.|تم رفض إذن الموقع. فعّله في المتصفح لإعادة المحاولة.
GPS is unavailable on this device or connection.|GPS غير متاح على هذا الجهاز أو الاتصال.
Tracking paused while the app is hidden.|تم إيقاف التتبع مؤقتًا أثناء إخفاء التطبيق.
No remaining route for this vehicle.|لا يوجد مسار متبقٍ لهذه المركبة.
Next delivery|التوصيل التالي
Distance to next|المسافة للنقطة التالية
Drive to next|وقت القيادة للنقطة التالية
Route remaining|المسافة المتبقية للمسار
Remaining drive estimate|وقت القيادة المتبقي تقديريًا
GPS accuracy|دقة GPS
<1 min|أقل من دقيقة
GPS fixes stay on this device unless you request GPS replanning or enable automatic GPS replanning. Street map tiles reveal the map viewport to OpenStreetMap; choose Offline to avoid tile requests. Estimated driving time, not turn-by-turn directions. Stop safely before using the screen.|تبقى إحداثيات GPS على هذا الجهاز ما لم تطلب إعادة التخطيط من موقعك أو تفعّل إعادة التخطيط التلقائية. ترسل خريطة الشوارع المنطقة المعروضة إلى OpenStreetMap؛ اختر الخريطة دون إنترنت لتجنب طلبات البلاطات. الوقت تقديري ولا توجد تعليمات انعطاف. توقف في مكان آمن قبل استخدام الشاشة.
Simulation · Static road estimates|محاكاة · تقديرات طرق ثابتة
Vehicle|المركبة
Complete next stop|إكمال النقطة التالية
Manage orders|إدارة الطلبات
Add or cancel deliveries|إضافة أو إلغاء التوصيلات
Choose a vehicle above to add or cancel its deliveries.|اختر مركبة من القائمة أعلاه لإضافة توصيلاتها أو إلغائها.
Select a vehicle to inspect its route.|اختر مركبة لعرض مسارها.
Pick delivery location|تحديد موقع التوصيل
Click a street on the map to place a new delivery.|اضغط على شارع بالخريطة لإضافة نقطة توصيل جديدة.
Parcels|الطرود
Total litres|الحجم الإجمالي (لتر)
Optional parcel & delivery details|تفاصيل اختيارية للطرود والتوصيل
Largest parcel (L)|حجم أكبر طرد (لتر)
Estimated from parcel count|يُقدّر من عدد الطرود
If blank, assumes equal-sized parcels.|عند ترك الحقل فارغًا، يُفترض تساوي أحجام الطرود.
Service after|بدء التسليم بعد
Service before|بدء التسليم قبل
Optional service-start window on the departure date.|نافذة زمنية اختيارية لبدء التسليم في تاريخ الانطلاق.
New parcels must be available on the selected vehicle.|يجب أن تكون الطرود الجديدة موجودة في المركبة المختارة.
This vehicle has no free capacity for another delivery.|لا توجد سعة متاحة لإضافة توصيلة أخرى إلى هذه المركبة.
Delivery volume exceeds this vehicle's free capacity.|حجم التوصيلة يتجاوز السعة المتاحة لهذه المركبة.
Largest parcel cannot exceed total delivery volume.|لا يمكن أن يتجاوز حجم أكبر طرد الحجم الإجمالي للتوصيلة.
Add delivery|إضافة طلب توصيل
Cancel delivery|إلغاء طلب توصيل
Map number · delivery ID. Select to locate it on the map.|رقم الخريطة · معرّف التوصيل. اختره لتحديد موقعه على الخريطة.
Cancelled parcels still occupy vehicle capacity in this pilot.|تظل الطرود الملغاة تشغل جزءًا من سعة المركبة في هذه النسخة التجريبية.
Traffic conditions|حالة المرور
Static estimates|تقديرات ثابتة
Paused|متوقف مؤقتًا
Test congestion|ازدحام افتراضي
Awaiting traffic update|بانتظار تحديث المرور
Change congestion area|تغيير منطقة الازدحام
Snapshot expired — switch to static estimates before replanning.|انتهت صلاحية لقطة البيانات · انتقل إلى التقديرات الثابتة قبل إعادة التخطيط.
Automatic traffic updates paused.|توقفت تحديثات المرور التلقائية مؤقتًا.
Live traffic|حركة المرور المباشرة
Auto-refresh every 10 minutes while this dispatch is open|تحديث تلقائي كل 10 دقائق أثناء فتح عملية التوصيل
Live source not configured.|لم يُضبط مصدر بيانات المرور المباشرة.
Refresh now|تحديث الآن
Test simulated congestion|اختبار الازدحام الافتراضي
For testing only. Switches off live traffic and slows a chosen area artificially.|للاختبار فقط. يوقف بيانات المرور المباشرة ويبطئ الحركة في منطقة مختارة افتراضيًا.
Choose congestion area on map|اختر منطقة الازدحام على الخريطة
No area selected|لم تُحدد منطقة
Test area radius (m)|نصف قطر منطقة الاختبار (متر)
Travel time|زمن القيادة
Run congestion test|تشغيل اختبار الازدحام
Reset congestion test|إعادة ضبط اختبار الازدحام
Return to planner|العودة إلى التخطيط
Preparing delivery locations…|جارٍ تجهيز مواقع التوصيل…
Interactive dispatch map|خريطة التوصيل التفاعلية
Map style|نوع الخريطة
Street|الشوارع
Offline|دون إنترنت
Online|متصل بالإنترنت
Fit route|ملاءمة المسار بالكامل
Fit|ملاءمة
Skip map markers|تجاوز علامات الخريطة
Map legend and controls|مفتاح الخريطة وأدواتها
Full screen|ملء الشاشة
Expand map|تكبير الخريطة
Exit full screen|الخروج من ملء الشاشة
Your delivery points will appear here|ستظهر نقاط التوصيل هنا
◆ Depot|◆ المستودع
● Stop|● نقطة توصيل
Central Cairo routing area|منطقة تخطيط المسارات بوسط القاهرة
Remove routes and retain delivery points|إزالة المسارات والإبقاء على نقاط التوصيل
Reset routes|إعادة ضبط المسارات
Replay route drawing|إعادة عرض رسم المسارات
↻ Replay|↻ إعادة العرض
Select your deliveries|اختر نقاط التوصيل
Dispatch results|نتائج التخطيط
Sum of vehicle duty time, including driving, service and waiting|مجموع أوقات عمل المركبات، بما في ذلك القيادة والتسليم والانتظار
Total duration|إجمالي المدة
Fleet workload|إجمالي عمل الأسطول
Route duration|مدة المسار
Fleet work left|عمل الأسطول المتبقي
Total drive left|إجمالي القيادة المتبقية
Total service left|إجمالي التسليم المتبقي
Last vehicle finish|انتهاء آخر مركبة
Duty time of this route, including driving, service and waiting.|مدة عمل هذا المسار، بما يشمل القيادة والتسليم والانتظار.
Total driving time across vehicles.|مجموع أزمنة القيادة للمركبات.
Driving time of this route.|وقت القيادة لهذا المسار.
Total service time across vehicles.|مجموع أزمنة التسليم للمركبات.
Service time of this route.|وقت التسليم لهذا المسار.
Estimated finish time of this route.|وقت الانتهاء التقديري لهذا المسار.
Remaining duty time of this vehicle, including driving, service and waiting.|وقت العمل المتبقي لهذه المركبة، بما يشمل القيادة والتسليم والانتظار.
Sum of remaining vehicle duty time, including driving, service and waiting.|مجموع أوقات العمل المتبقية للمركبات، بما يشمل القيادة والتسليم والانتظار.
Remaining driving time of this vehicle.|وقت القيادة المتبقي لهذه المركبة.
Total remaining driving time across vehicles.|مجموع أوقات القيادة المتبقية للمركبات.
Remaining service time of this vehicle.|وقت التسليم المتبقي لهذه المركبة.
Total remaining service time across vehicles.|مجموع أوقات التسليم المتبقية للمركبات.
Estimated finish time of this vehicle.|وقت الانتهاء التقديري لهذه المركبة.
Total drive|إجمالي القيادة
Total service|إجمالي التسليم
Clock time when the last vehicle finishes|الوقت الذي تنتهي فيه آخر مركبة
Expected finish|الانتهاء المتوقع
Stops|النقاط
Vehicles|المركبات
Central Cairo · Simulation estimates · Static roads|وسط القاهرة · تقديرات المحاكاة · شبكة طرق ثابتة
Start dispatch|بدء التوصيل
Delivery schedule|جدول التوصيل
Dispatch progress|تقدّم التوصيل
Waiting for dispatch|في انتظار بدء التوصيل
Refresh status|تحديث الحالة
Order|الترتيب
Stop|نقطة التوصيل
ETA|الوصول المتوقع
Service|التسليم
Window|النافذة الزمنية
Status|الحالة
Delivery details|تفاصيل التوصيل
Click streets to add delivery locations, drag pins to move them, then change parcel quantities and optional time windows.|اضغط على الشوارع لإضافة مواقع التوصيل، واسحب العلامات لتغيير مواقعها، ثم عدّل كميات الطرود والنوافذ الزمنية الاختيارية.
Edit points on map|تعديل النقاط على الخريطة
Clear draft|مسح المسودة
No delivery stops added yet. Place the depot first, then choose Add stop on the map.|لم تُضف نقاط توصيل بعد. حدّد المستودع أولًا، ثم اختر «إضافة نقطة» على الخريطة.
Latitude|خط العرض
Longitude|خط الطول
Total L|إجمالي اللترات
Largest L|حجم الأكبر (لتر)
Window opens|بداية النافذة
Window closes|نهاية النافذة
Delivery windows use local clock time on the departure date. The example volume defaults are editable assumptions. Routing is restricted to the outlined central Cairo area.|تستخدم نوافذ التوصيل التوقيت المحلي في تاريخ الانطلاق. أحجام الطرود الافتراضية مجرد افتراضات قابلة للتعديل. يقتصر تخطيط المسار على منطقة وسط القاهرة المحدّدة.
Save dispatch|حفظ خطة التوصيل
Export CSV|تصدير CSV
Export JSON|تصدير JSON
Select and optimize a route to inspect stop order and estimated duration.|اختر مسارًا وحسّنه لعرض ترتيب النقاط والمدة المقدّرة.
Delivery windows|مواعيد التوصيل
Window estimates (not enforced)|تقديرات المواعيد (غير إلزامية)
Waiting time|وقت الانتظار
Late stops (est.)|الطلبات المتأخرة (تقدير)
Compare the optimized route against the simulated reference driver|قارن المسار المحسّن بمسار السائق المرجعي الافتراضي
Compare simulated driver|مقارنة بالسائق الافتراضي
Estimate operating time cost|تقدير تكلفة وقت التشغيل
Cost per vehicle hour (EGP)|تكلفة ساعة عمل المركبة (جنيه مصري)
Enter your own rate|أدخل التكلفة التي تناسبك
ESTIMATED TIME COST|التكلفة الزمنية المقدّرة
Based on estimated vehicle duty time only. Excludes fuel, tolls, fixed costs and real-world validation.|يعتمد فقط على التقدير الزمني لعمل المركبة. لا يشمل الوقود أو الرسوم أو التكاليف الثابتة، ولم يُتحقق منه ميدانيًا.
All vehicles|جميع المركبات
Find stop|البحث عن نقطة
Stop ID|معرّف النقطة
Search stop ID|البحث بمعرّف نقطة التوصيل
Packages|الطرود
Saved dispatches|خطط التوصيل المحفوظة
Save a completed plan to reopen it in this browser. Nothing is uploaded.|احفظ الخطة المكتملة لإعادة فتحها في هذا المتصفح. لا يتم رفع أي بيانات.
Saved plans stay in this browser for review and export. Optimize again to start a new dispatch.|تبقى الخطط المحفوظة في هذا المتصفح للمراجعة والتصدير. أعد تحسين المسارات لبدء توصيل جديد.
Save the estimated route, stops and timetable for review and export. Optimize again before starting a new dispatch. Only save records on a device you trust.|احفظ المسار التقديري والنقاط والجدول للمراجعة والتصدير. أعد تحسين المسارات قبل بدء توصيل جديد. احفظ السجلات على جهاز تثق به فقط.
No saved dispatches yet.|لا توجد خطط توصيل محفوظة بعد.
Optimize a route and save it for later review.|حسّن المسار واحفظه لمراجعته لاحقًا.
Workspace guide|دليل الاستخدام
Plan routes, manage deliveries and connect your drivers.|خطط المسارات وأدر التوصيلات وتواصل مع السائقين.
Choose your deliveries|اختر نقاط التوصيل
Select a demo dispatch, import a delivery CSV, or place stops on the map in the supported Cairo area.|اختر خطة تجريبية أو استورد ملف CSV أو أضف نقاطًا على الخريطة داخل منطقة القاهرة المدعومة.
Plan the dispatch|خطط للتوصيل
Choose vehicles, capacity and delivery windows. Optimize to estimate arrival times.|حدد المركبات وسعتها ونوافذ التوصيل الزمنية. حسّن المسارات لتقدير أوقات الوصول.
Review and dispatch|راجع وابدأ التوصيل
Inspect the stops, filter by vehicle, then start dispatch or export the plan.|استعرض نقاط التوصيل وصفّها حسب المركبة ثم ابدأ التوصيل أو صدّر الخطة.
Create one private link per assigned vehicle after starting dispatch.|أنشئ رابطًا خاصًا لكل مركبة مخصصة بعد بدء التوصيل.
Drivers see only their route, confirm stops and choose whether to share a location.|يرى السائقون مسارهم فقط ويؤكدون نقاط التوصيل ويختارون مشاركة موقعهم.
Renew or revoke a driver link at any time.|يمكنك تجديد رابط السائق أو إلغاؤه في أي وقت.
Open the driver link, select Start GPS and grant permission.|افتح رابط السائق واختر تشغيل GPS وامنح الإذن.
Follow the estimated route and confirm deliveries manually. Stop safely before interacting.|اتبع المسار التقديري وأكّد التوصيلات يدويًا. توقّف بأمان قبل التفاعل.
Navigation is foreground-only and does not provide turn-by-turn directions.|تعمل الملاحة أثناء ظهور التطبيق ولا تقدم تعليمات الملاحة عند كل منعطف.
Before going offline|قبل قطع الاتصال
Open the app online, wait for the offline map to be ready, then optimize and start your dispatch.|افتح التطبيق أثناء الاتصال وانتظر تجهيز الخريطة دون إنترنت، ثم حسّن المسارات وابدأ التوصيل.
While offline|دون اتصال
View saved routes and dispatch progress. Order changes, delivery confirmations, optimization and live traffic require a connection.|استعرض المسارات المحفوظة وتقدّم التوصيل. تتطلب تغييرات الطلبات وتأكيد التوصيلات والتحسين وحركة المرور المباشرة اتصالًا بالإنترنت.
Recover saved progress|استعادة التقدّم المحفوظ
Existing queued updates synchronize on reconnect. If recovery fails, export your saved progress before returning to the planner. Browser storage can be cleared.|تتم مزامنة التحديثات الموجودة في قائمة الانتظار عند إعادة الاتصال. إذا تعذرت الاستعادة، صدّر التقدّم المحفوظ قبل العودة للتخطيط. قد تُحذف بيانات المتصفح المحلية.
About this pilot|حول هذه النسخة التجريبية
Simulated data|بيانات افتراضية
Use fictional deliveries in the public demo. Estimates are not validated delivery performance.|استخدم توصيلات افتراضية في العرض العام. التقديرات ليست قياسًا مثبتًا لأداء التوصيل الفعلي.
Coverage and traffic|التغطية وحركة المرور
Routing is supported in the outlined central Cairo area. The online street map shows road names, not live congestion. The offline map uses bundled Cairo streets without viewport requests. Optional sampled live traffic requires configuration and internet and has partial coverage.|يدعم التخطيط منطقة وسط القاهرة المحددة على الخريطة. تعرض الخريطة المتصلة أسماء الطرق لا الازدحام المباشر. تستخدم الخريطة دون اتصال شوارع القاهرة المضمّنة دون إرسال طلبات للمنطقة المعروضة. تتطلب عينات المرور المباشرة الاختيارية الإعداد والاتصال بالإنترنت وتغطي جزءًا من المنطقة.
Data and location privacy|خصوصية البيانات والموقع
CSV inputs go to the selected planning server. Saved plans and offline progress stay on this device; use a trusted device. Public demo tracking is fictional. Private deployments may enable explicit, foreground GPS sharing or replanning with driver consent; a replan sends a fresh fix. Otherwise GPS fixes stay on the device. No position history is stored.|تُرسل مدخلات CSV إلى خادم التخطيط المحدد. تبقى الخطط المحفوظة والتقدّم دون اتصال على هذا الجهاز، فاستخدم جهازًا موثوقًا. التتبع في العرض العام افتراضي. قد تسمح النسخ الخاصة بمشاركة GPS أو إعادة التخطيط أثناء ظهور التطبيق وبموافقة السائق؛ ترسل إعادة التخطيط موقعًا حديثًا. بخلاف ذلك تبقى إحداثيات GPS على الجهاز. لا يُخزّن سجل للمواقع.
Reset and restart|إعادة ضبط وبدء التوصيل
Reset routes retains selected delivery points and fleet settings. Start dispatch creates a checkpoint-based simulation; drivers confirm deliveries while dispatchers manage orders and monitor the fleet.|تحافظ إعادة ضبط المسارات على نقاط التوصيل وإعدادات الأسطول. يبدأ التوصيل محاكاة قائمة على نقاط التوقف؛ يؤكد السائقون التوصيلات بينما يدير المسؤولون الطلبات ويراقبون الأسطول.
1. Choose your deliveries|1. اختر نقاط التوصيل
Select a demo dispatch, import a delivery CSV, or place stops directly on the map in the supported Cairo area.|اختر خطة تجريبية، أو استورد ملف CSV للتوصيل، أو أضف النقاط مباشرة على الخريطة داخل منطقة القاهرة المدعومة.
2. Plan the dispatch|2. خطّط للتوصيل
Choose vehicle count, capacity and delivery windows. Optimize to assign stops and estimate arrival times.|حدّد عدد المركبات وسعتها ونوافذ التوصيل الزمنية. حسّن المسارات لتوزيع النقاط وتقدير أوقات الوصول.
3. Review and share|3. راجع وشارك
Inspect numbered stops on the map, filter the vehicle manifest, and export your plan.|استعرض نقاط التوصيل المرقمة على الخريطة، وصفِّ كشف المركبات، وصدّر خطتك.
This pilot uses simulated delivery data and static road estimates with optional sampled live traffic. Street tiles require internet and show road names, not live congestion. Browse anywhere with Street; the outlined central Cairo area is the supported routing region. The Offline layer shows bundled Cairo streets without viewport requests. CSV inputs are sent to the selected server for planning; saved plans and offline progress stay on this device. Use fictional stops in the public demo. Reset routes keeps your selected stops and fleet settings. Start dispatch opens a checkpoint-based simulation. Complete stops, add or cancel orders and replan remaining deliveries. Optional live traffic refreshes automatically when configured and online, with partial coverage. Optional GPS navigation is foreground-only. Replanning from GPS sends the selected position to the server; otherwise raw fixes remain on this device. It does not validate actual delivery performance, report fleet locations, or provide turn-by-turn directions.|تستخدم هذه النسخة التجريبية بيانات توصيل افتراضية وتقديرات ثابتة للطرق، مع حركة مرور مباشرة اختيارية ومحدودة التغطية. تتطلب خريطة الشوارع الإنترنت وتعرض أسماء الطرق لا الازدحام المباشر. يمكنك تصفح أي مكان بخريطة الشوارع، لكن منطقة التخطيط المدعومة هي وسط القاهرة الموضحة على الخريطة. تعرض خريطة دون إنترنت شوارع القاهرة المضمّنة دون إرسال طلبات للمنطقة المعروضة. تُرسل مدخلات CSV إلى الخادم المحدد للتخطيط؛ وتبقى الخطط المحفوظة وتقدم التوصيل دون إنترنت على هذا الجهاز. استخدم نقاطًا افتراضية في العرض العام. تحافظ إعادة ضبط المسارات على النقاط المحددة وإعدادات الأسطول. يبدأ التوصيل محاكاة قائمة على نقاط التوقف. أكمل النقاط أو أضف وألغِ الطلبات وأعد تخطيط التوصيلات المتبقية. تُحدّث حركة المرور المباشرة الاختيارية تلقائيًا عند إعدادها والاتصال بالإنترنت، بتغطية جزئية. تعمل ملاحة GPS الاختيارية أثناء ظهور التطبيق. ترسل إعادة التخطيط من GPS الموقع المحدد إلى الخادم؛ وفيما عدا ذلك تبقى الإحداثيات على هذا الجهاز. لا تعني تحققًا ميدانيًا ولا تتبع الأسطول ولا تقدّم تعليمات انعطاف.
This saves the estimated route, stops and timetable in your current browser, even after closing the page. Only save records on a device you trust.|يحفظ هذا المسار المقدّر ونقاطه وجدوله الزمني داخل المتصفح الحالي، حتى بعد إغلاق الصفحة. احفظ السجلات على جهاز تثق به فقط.
Dispatch name|اسم خطة التوصيل
Enter a dispatch name.|أدخل اسم خطة التوصيل.
Use 80 characters or fewer.|استخدم 80 حرفًا أو أقل.
No dispatch is available to save.|لا توجد خطة توصيل متاحة للحفظ.
Could not save this dispatch on this device. Check browser storage and try again.|تعذّر حفظ خطة التوصيل على هذا الجهاز. تحقّق من مساحة تخزين المتصفح وحاول مجددًا.
No offline progress is available to export.|لا يوجد تقدّم دون اتصال متاح للتصدير.
Could not export offline progress. Try again before clearing browser storage.|تعذّر تصدير التقدّم دون اتصال. حاول مجددًا قبل مسح تخزين المتصفح.
Morning Cairo dispatch|جولة توصيل صباحية بالقاهرة
Cancel|إلغاء
Confirm|تأكيد
Clear delivery draft?|مسح مسودة التوصيل؟
Clear draft|مسح المسودة
Cancel delivery?|إلغاء التوصيلة؟
Return to planner?|العودة إلى التخطيط؟
Replace driver link?|استبدال رابط السائق؟
The previous link will stop working. Share the new link with the assigned driver.|سيتوقف الرابط السابق عن العمل. شارك الرابط الجديد مع السائق المخصص.
The driver will lose access and the shared position will be cleared.|سيفقد السائق إمكانية الوصول وسيتم حذف موقعه المشترك.
Revoke driver link?|إلغاء رابط السائق؟
Delete saved dispatch?|حذف خطة التوصيل المحفوظة؟
This saved dispatch will be removed from this browser.|ستُحذف خطة التوصيل المحفوظة من هذا المتصفح.
Replan from GPS?|إعادة التخطيط من موقع GPS؟
Route changed. Check the updated deliveries.|تم تغيير المسار. راجع التوصيلات المحدّثة.
Dispatch changed. Review before returning to the planner.|تغير التوزيع. راجعه قبل العودة إلى التخطيط.
Save locally|حفظ محليًا
No window|لا توجد نافذة
Late estimate|تأخير متوقع
On schedule|ضمن الموعد
Not evaluated|غير مُقيّم
EST. COMPLETION|المدة المقدّرة للانتهاء
TOTAL SERVICE|إجمالي التسليم
TOTAL WAITING|إجمالي الانتظار
LATE STOPS (EST.)|النقاط المتأخرة (تقدير)
Routes ready|المسارات جاهزة
Review the schedule or start dispatch.|راجع جدول التوصيل أو ابدأ التوزيع.
Review the saved route.|راجع المسار المحفوظ.
Review dispatch|راجع خطة التوصيل
No feasible plan found. Try more capacity or disable hard windows.|تعذّر العثور على خطة ممكنة. جرّب زيادة السعة أو إلغاء القيود الإلزامية للنوافذ الزمنية.
No feasible plan found|تعذّر العثور على خطة ممكنة
No feasible route was found within the search limit.|لم يُعثر على مسار ممكن ضمن حد البحث.
Try adjusting delivery windows or vehicle capacity.|جرّب تعديل مواعيد التوصيل أو سعة المركبات.
A delivery point is outside the supported road graph (150 m snap limit).|تقع نقطة توصيل خارج شبكة الطرق المدعومة (حد المسافة إلى الطريق 150 مترًا).
Increase capacity or adjust the fleet.|زد السعة أو عدّل عدد المركبات.
Dispatch optimized.|تم تحسين خطة التوصيل.
Custom local input — no reference score.|بيانات محلية مخصّصة، دون نتيجة مرجعية للمقارنة.
Fleet drive time is the sum across vehicles.|زمن قيادة الأسطول هو مجموع أزمنة قيادة جميع المركبات.
Arrival estimates are diagnostic; delivery windows were not enforced.|أوقات الوصول تقديرية للفحص؛ لم تُفرض قيود النوافذ الزمنية.
ETA unavailable|زمن الوصول غير متاح
Anytime|في أي وقت
No current optimized dispatch. Run the planner to calculate a new route.|لا توجد خطة محسّنة حاليًا. شغّل التخطيط لحساب مسار جديد.
Choose a point inside the outlined Cairo routing area.|اختر نقطة داخل منطقة التخطيط المحددة بالقاهرة.
Manual dispatch supports up to 100 stops.|يدعم التخطيط اليدوي حتى 100 نقطة توصيل.
Draft changed · optimize when ready|تم تعديل المسودة · حسّن المسارات عندما تكون جاهزًا
That point is outside the supported Cairo area.|هذه النقطة خارج منطقة القاهرة المدعومة.
Add delivery points|إضافة نقاط التوصيل
Draft mode · select the depot and delivery streets|وضع المسودة · حدّد المستودع وشوارع التوصيل
No depot placed|لم يُحدد المستودع
Remove|إزالة
Place a depot on the map first.|حدّد المستودع على الخريطة أولًا.
Add at least one delivery stop.|أضف نقطة توصيل واحدة على الأقل.
Click the new depot location on the map.|اضغط على موقع المستودع الجديد على الخريطة.
Click delivery streets on the map.|اضغط على شوارع التوصيل على الخريطة.
Clear the current unsaved delivery draft?|هل تريد مسح مسودة التوصيل الحالية غير المحفوظة؟
Loading points|جارٍ تحميل النقاط
Select deliveries|اختر نقاط التوصيل
Upload a CSV and enter the depot and departure time.|ارفع ملف CSV وأدخل موقع المستودع ووقت الانطلاق.
Ready to optimize.|جاهز لتحسين المسارات.
Extract the complete V2 bundle to enable optimization.|استخرج الحزمة الكاملة للإصدار الثاني لتفعيل تحسين المسارات.
Review input|راجع البيانات المدخلة
Routes reset. Optimize again when ready.|تمت إعادة ضبط المسارات. حسّن المسارات مجددًا عندما تكون جاهزًا.
Routes reset. Upload the original CSV to optimize again.|تمت إعادة ضبط المسارات. ارفع ملف CSV الأصلي للتحسين مجددًا.
Fleet updated. Optimize to calculate new routes.|تم تحديث الأسطول. حسّن المسارات لحساب مسارات جديدة.
CSV exceeds 100 KB.|حجم ملف CSV يتجاوز 100 كيلوبايت.
Synthetic sample loaded · edit or upload your own CSV|تم تحميل المثال الافتراضي · عدّله أو ارفع ملف CSV الخاص بك
Reading CSV…|جارٍ قراءة ملف CSV…
Checking your delivery input…|جارٍ التحقق من بيانات التوصيل…
Checking CSV and delivery details…|جارٍ التحقق من ملف CSV وتفاصيل التوصيل…
Enter delivery details|أدخل تفاصيل التوصيل
CSV validated|تم التحقق من ملف CSV
Review CSV and delivery details|راجع ملف CSV وتفاصيل التوصيل
File not accepted|لم يتم قبول الملف
Loading sample CSV…|جارٍ تحميل المثال…
Sample unavailable.|المثال غير متاح.
Download sample|تنزيل المثال
Capacity|السعة
Optimizing…|جارٍ تحسين المسارات…
Optimizing your delivery routes…|جارٍ تحسين مسارات التوصيل…
Optimizing again. Previous route remains visible.|جارٍ إعادة التحسين. يظل المسار السابق معروضًا.
Still optimizing. Larger dispatches can take longer.|لا يزال التحسين جاريًا. قد تستغرق الطلبات الكبيرة وقتًا أطول.
Previous plan kept.|تم الاحتفاظ بالخطة السابقة.
Upload a CSV or load the sample first.|ارفع ملف CSV أو حمّل المثال أولًا.
Dispatch plan generated.|تم إنشاء خطة التوصيل.
TomTom snapshot|لقطة بيانات TomTom
Previous TomTom snapshot|لقطة بيانات TomTom السابقة
Live traffic unavailable · Static estimates|بيانات المرور المباشرة غير متاحة · تقديرات ثابتة
Last update failed|فشل التحديث الأخير
Refresh limit reached|تم بلوغ حد التحديثات
Refreshing traffic and estimated routes…|جارٍ تحديث بيانات المرور والمسارات المقدّرة…
Traffic update could not produce a feasible plan. Previous plan retained; review before dispatch.|تعذّر إنشاء خطة ممكنة بعد تحديث حالة المرور. تم الاحتفاظ بالخطة السابقة؛ راجعها قبل بدء التوصيل.
Live travel estimates refreshed.|تم تحديث تقديرات زمن القيادة المباشرة.
Live traffic unavailable. Displaying static estimates.|بيانات المرور المباشرة غير متاحة. يتم عرض التقديرات الثابتة.
Traffic refresh not applied|لم يُطبّق تحديث المرور
Saved result restored. Upload a CSV or load sample to re-optimize.|تمت استعادة الخطة المحفوظة. ارفع ملف CSV أو حمّل المثال للتحسين مجددًا.
Saved dispatch restored · select a new input to calculate another plan|تمت استعادة خطة التوصيل المحفوظة · اختر بيانات جديدة لحساب خطة أخرى
Saved plan for review. Optimize again to start a dispatch.|خطة محفوظة للمراجعة. أعد تحسين المسارات لبدء التوصيل.
Route restored. Ready to start dispatch.|تمت استعادة المسار. يمكنك بدء التوصيل.
Ready to plan.|جاهز للتخطيط.
Missing trained artifacts. Extract the complete V2 bundle.|ملفات النماذج المدرّبة غير موجودة. استخرج الحزمة الكاملة للإصدار الثاني.
Remaining duration|المدة المتبقية
Remaining drive|القيادة المتبقية
Remaining service|التسليم المتبقي
Pending stops|النقاط المتبقية
Active vehicles|المركبات النشطة
Click a location on the map…|اضغط على موقع بالخريطة…
Change delivery location|تغيير موقع التوصيل
Live traffic is not configured. See the project setup guide.|لم تُضبط حركة المرور المباشرة. راجع دليل إعداد المشروع.
Snapshot expired — waiting for automatic update.|انتهت صلاحية لقطة البيانات · بانتظار التحديث التلقائي.
Snapshot expired — refresh before replanning.|انتهت صلاحية لقطة البيانات · حدّثها قبل إعادة التخطيط.
Test congestion active; live traffic off.|اختبار الازدحام نشط؛ بيانات المرور المباشرة متوقفة.
Live updates enabled; static estimates until a successful snapshot.|التحديث المباشر مفعّل؛ تُستخدم تقديرات ثابتة حتى نجاح الحصول على لقطة حديثة.
Using static road estimates. Enable live traffic to update automatically.|يتم استخدام تقديرات شبكة الطرق الثابتة. فعّل المرور المباشر للتحديث تلقائيًا.
All deliveries processed; automatic updates paused.|تمت معالجة جميع عمليات التوصيل؛ توقفت التحديثات التلقائية.
Manage dispatch|إدارة عملية التوصيل
Replan the remaining deliveries as conditions change.|أعد تخطيط عمليات التوصيل المتبقية عند تغيّر الظروف.
Dynamic dispatch|التوصيل الديناميكي
Simulated congestion|ازدحام افتراضي
Simulation|محاكاة
Static road estimates|تقديرات شبكة طرق ثابتة
No live tracking|لا يوجد تتبع مباشر
Pending|قيد الانتظار
Completed|مكتملة
Cancelled|ملغاة
Starting local dispatch simulation…|جارٍ بدء محاكاة التوصيل…
Dispatch started. Complete a stop or change an order or traffic conditions.|بدأت عملية التوصيل. أكمل نقطة أو عدّل طلبًا أو حالة المرور.
Refreshing live traffic…|جارٍ تحديث حالة المرور المباشرة…
Completing delivery…|جارٍ إكمال نقطة التوصيل…
Replanning remaining deliveries…|جارٍ إعادة تخطيط التوصيلات المتبقية…
Live traffic monitoring active.|متابعة حركة المرور المباشرة نشطة.
Update not applied|لم يُطبّق التحديث
Selecting location… click a street inside Cairo.|جارٍ اختيار الموقع… اضغط على شارع داخل القاهرة.
Click a street inside the outlined Cairo routing area.|اضغط على شارع داخل منطقة تخطيط المسارات المحددة بالقاهرة.
Outside service area. Pick a Cairo street.|خارج منطقة التوصيل. اختر شارعًا بالقاهرة.
Choose a location inside the outlined Cairo routing area.|اختر موقعًا داخل منطقة التخطيط المحددة بالقاهرة.
✓ Location selected|✓ تم تحديد الموقع
Location selected. Apply the change when ready.|تم اختيار الموقع. طبّق التغيير عند الانتهاء.
Enter both window times with closing after opening.|أدخل بداية النافذة ونهايتها بحيث تكون النهاية بعد البداية.
Stop completed. Remaining routes recalculated from the vehicle checkpoint.|تم إكمال نقطة التوصيل. تم حساب المسارات المتبقية انطلاقًا من آخر نقطة للمركبة.
New order loaded onto selected vehicle. Remaining stops reoptimized.|تمت إضافة الطلب الجديد إلى المركبة المختارة. أُعيد تحسين النقاط المتبقية.
Order cancelled. Its parcel stays aboard; remaining stops reoptimized.|تم إلغاء الطلب، ويظل طرده في المركبة. أُعيد تحسين النقاط المتبقية.
Simulated congestion applied. Driving times and remaining routes updated.|تم تطبيق الازدحام الافتراضي وتحديث أزمنة القيادة والمسارات المتبقية.
Traffic scenario cleared. Remaining routes use static road estimates.|تم إلغاء سيناريو الازدحام. تستخدم المسارات المتبقية تقديرات الطرق الثابتة.
Live traffic enabled. Automatic updates every 10 minutes.|تم تفعيل حركة المرور المباشرة والتحديث التلقائي كل 10 دقائق.
Live traffic switched off. Estimates now use static roads.|تم إيقاف حركة المرور المباشرة. تُستخدم الآن تقديرات شبكة الطرق الثابتة.
Live road speeds refreshed; remaining times updated.|تم تحديث سرعات الطرق المباشرة والأزمنة المتبقية.
Automatic traffic update received.|تم استلام تحديث تلقائي لحركة المرور.
Dispatch status refreshed.|تم تحديث حالة التوصيل.
Return to the original plan? Current dispatch progress will be discarded and automatic traffic updates will stop.|هل تريد العودة إلى الخطة الأصلية؟ سيُحذف تقدّم عملية التوصيل الحالية وتتوقف تحديثات المرور التلقائية.
Simulation ended. Original delivery plan restored.|انتهت المحاكاة وتمت استعادة خطة التوصيل الأصلية.
Offline names unavailable|أسماء الشوارع دون إنترنت غير متاحة
Street basemap · OpenStreetMap|خريطة الشوارع · OpenStreetMap
Online tiles unavailable · showing local road network|خرائط الإنترنت غير متاحة · يتم عرض شبكة الطرق المحلية
Named Cairo street map · offline|خريطة شوارع القاهرة بأسمائها · دون إنترنت
Loading street tiles · online|جارٍ تحميل خريطة الشوارع · متصل بالإنترنت
Local Cairo road network · offline|شبكة طرق القاهرة المحلية · دون إنترنت
Local map · Cairo streets only|خريطة محلية · شوارع القاهرة فقط
VEHICLE CHECKPOINT|نقطة توقف المركبة
Vehicle checkpoint|نقطة توقف المركبة
Shared vehicle checkpoints|نقاط توقف المركبات المشتركة
Shared location|موقع مشترك
Deliveries at this location|التوصيلات في هذا الموقع
S Shared stops|S نقاط توصيل مشتركة
Vehicles at this checkpoint|المركبات عند هذه النقطة
Vehicle at this checkpoint|المركبة عند هذه النقطة
COMPLETED DELIVERY|تم التوصيل
ORIGIN|نقطة الانطلاق
DELIVERY STOP|نقطة التوصيل
Distribution depot|مستودع التوزيع
Unassigned|غير مخصّصة
Depot|المستودع
╌ Driver baseline|╌ مسار السائق المرجعي
● Delivery stop|● نقطة توصيل
V Vehicle checkpoint|V نقطة توقف المركبة
✓ Completed|✓ مكتملة
Move depot|نقل المستودع
◆ Draft depot|◆ مستودع المسودة
● Draft delivery stops|● نقاط توصيل المسودة
Zoom in|تكبير
Zoom out|تصغير
Close popup|إغلاق التفاصيل
Local storage limit reached. Remove an older saved dispatch.|تم بلوغ الحد الأقصى للتخزين المحلي. احذف خطة محفوظة قديمة.
No saved dispatches yet. Optimize a route and select Save dispatch.|لا توجد خطط توصيل محفوظة بعد. حسّن مسارًا واختر «حفظ خطة التوصيل».
Local input|بيانات محلية
Drive|القيادة
Open plan|فتح الخطة
Delete|حذف
Saved dispatch removed.|تم حذف خطة التوصيل المحفوظة.
Dispatch saved in this browser.|تم حفظ خطة التوصيل في هذا المتصفح.
Failed to fetch|تعذّر الاتصال بالخادم
Load failed|تعذّر التحميل
NetworkError when attempting to fetch resource.|حدث خطأ في الاتصال بالشبكة.
Invalid dynamic dispatch seed.|بيانات بدء عملية التوصيل غير صالحة.
Invalid fleet capacity.|سعة الأسطول غير صالحة.
Invalid vehicle assignments.|توزيع الطلبات على المركبات غير صالح.
Reserved vehicle checkpoint identifier used as a delivery ID.|استُخدم معرّف مخصص لنقطة توقف المركبة كمعرّف توصيل.
Each order must belong to exactly one vehicle.|يجب أن يكون كل طلب تابعًا لمركبة واحدة فقط.
Dispatch points must be inside the supported Cairo area.|يجب أن تقع نقاط التوصيل داخل منطقة القاهرة المدعومة.
Remaining route timing is unavailable.|الأزمنة المتبقية للمسار غير متاحة.
Choose a vehicle with a pending next stop.|اختر مركبة لديها نقطة توصيل تالية معلّقة.
Order has already been processed.|تمت معالجة الطلب مسبقًا.
Only a remaining order can be cancelled.|لا يمكن إلغاء إلا طلب متبقٍ.
Select a vehicle and stay within 100 dispatch records.|اختر مركبة ولا تتجاوز 100 سجل توصيل.
New orders must be inside the Cairo routing area.|يجب أن تكون الطلبات الجديدة داخل منطقة التخطيط بالقاهرة.
Enter a positive parcel count and volume.|أدخل عددًا وحجمًا موجبَين للطرود.
No live snapshot available.|لا تتوفر لقطة بيانات مباشرة.
Unknown dispatch event.|حدث توصيل غير معروف.
Choose a congestion area inside Cairo, 100–1500 m radius, and slowdown between 1 and 5.|اختر منطقة ازدحام داخل القاهرة بنصف قطر من 100 إلى 1500 متر ومعامل إبطاء بين 1 و5.
Live traffic requires OPTIMILE_TOMTOM_KEY on the local server.|تتطلب بيانات المرور المباشرة إعداد مفتاح OPTIMILE_TOMTOM_KEY على الخادم المحلي.
Install requirements.txt to enable live traffic.|ثبّت متطلبات requirements.txt لتفعيل بيانات المرور المباشرة.
Live traffic unavailable: check the API key or free usage limit.|بيانات المرور المباشرة غير متاحة. تحقّق من مفتاح API أو حد الاستخدام المجاني.
No usable live traffic samples were returned; previous snapshot unchanged.|لم يتم إرجاع قياسات مرور مباشرة قابلة للاستخدام؛ بقيت اللقطة السابقة دون تغيير.
Live traffic snapshot is older than fifteen minutes. Refresh it or switch to static estimates before replanning.|عمر لقطة المرور المباشرة أكثر من 15 دقيقة. حدّثها أو انتقل للتقديرات الثابتة قبل إعادة التخطيط.
Live samples did not reliably match Cairo road geometry; previous snapshot unchanged.|لم تتطابق قياسات المرور المباشرة مع شبكة طرق القاهرة بصورة موثوقة؛ بقيت اللقطة السابقة دون تغيير.
Unknown traffic source.|مصدر بيانات المرور غير معروف.
Hosted traffic requires persistent budget storage.|يتطلب المرور المباشر المستضاف تخزينًا دائمًا لحد الاستخدام.
Hosted traffic budget record is invalid.|سجل حد استخدام المرور المباشر غير صالح.
Demo runtime assets not ready.|ملفات تشغيل النسخة التجريبية غير جاهزة.
Unknown synthetic route.|مسار افتراضي غير معروف.
Invalid synthetic route provenance.|مصدر بيانات المسار الافتراضي غير صالح.
Choose uniform or individual capacity, not both.|اختر سعة موحّدة أو سعة لكل مركبة، وليس الخيارين معًا.
Provide one finite positive capacity per vehicle.|أدخل سعة موجبة وصالحة لكل مركبة.
Trained V2 artifacts are missing.|ملفات النماذج المدرّبة للإصدار الثاني غير موجودة.
Local custom planning supports at most 100 stops.|يدعم التخطيط المحلي المخصّص حتى 100 نقطة توصيل.
Both time-window bounds are required.|يجب إدخال حدّي النافذة الزمنية.
Unknown demo dispatch.|خطة تجريبية غير معروفة.
Invalid demo dispatch provenance.|مصدر بيانات الخطة التجريبية غير صالح.
Local sample dataset missing.|بيانات المثال المحلي غير موجودة.
Optional offline named basemap is unavailable.|خريطة الشوارع الاختيارية دون إنترنت غير متاحة.
Dispatch session expired or the server restarted. Start a new simulation.|انتهت جلسة التوصيل أو أُعيد تشغيل الخادم. ابدأ محاكاة جديدة.
Too many active local dispatches. End one before starting another.|يوجد عدد كبير من عمليات التوصيل النشطة. أنهِ إحداها قبل بدء أخرى.
Dispatch has a newer update. Refresh its current state.|يوجد تحديث أحدث لعملية التوصيل. حدّث حالتها الحالية.
Set OPTIMILE_TOMTOM_KEY on the local server to use live traffic.|اضبط مفتاح OPTIMILE_TOMTOM_KEY على الخادم المحلي لاستخدام المرور المباشر.
No deliveries remaining; live traffic is not needed.|لا توجد توصيلات متبقية؛ لا حاجة لبيانات المرور المباشرة.
No usable live traffic snapshot is available.|لا تتوفر لقطة مرور مباشرة قابلة للاستخدام.
Demo is processing another request. Please try again shortly.|تعالج النسخة التجريبية طلبًا آخر. حاول مرة أخرى بعد قليل.
Central Cairo|وسط القاهرة
Simulation estimates|تقديرات المحاكاة
Static roads|طرق ثابتة
Internet required|يتطلب اتصالًا بالإنترنت
Connection and device storage|حالة الاتصال والتخزين على الجهاز
Retry synchronization|إعادة محاولة المزامنة
Export offline progress|تصدير تقدّم التوصيل دون إنترنت
Online · offline map unavailable on this device.|متصل بالإنترنت · خريطة الاستخدام دون إنترنت غير متاحة على هذا الجهاز.
Online · preparing offline map…|متصل بالإنترنت · جارٍ تجهيز خريطة الاستخدام دون إنترنت…
New app version ready. Reopen the app when convenient.|يتوفر إصدار جديد من التطبيق. أعد فتحه في الوقت المناسب.
Online · offline map ready on this device.|متصل بالإنترنت · الخريطة جاهزة للاستخدام دون إنترنت على هذا الجهاز.
Offline · saved route only. No new optimization or live traffic.|دون إنترنت · المسار المحفوظ فقط. لا يمكن تحسين المسارات من جديد أو تحديث المرور المباشر.
Synchronization needs attention. Local progress is preserved.|تعذّرت المزامنة وتحتاج إلى مراجعة. تقدّمك المحلي محفوظ.
Connecting · saved deliveries are waiting to synchronize.|جارٍ الاتصال · نقاط التوصيل المحفوظة بانتظار المزامنة.
Offline storage is not available in this browser.|التخزين دون إنترنت غير متاح في هذا المتصفح.
Saved offline dispatch uses an unsupported version.|خطة التوصيل المحفوظة دون إنترنت تستخدم إصدارًا غير مدعوم.
Could not read saved offline dispatch.|تعذّرت قراءة خطة التوصيل المحفوظة دون إنترنت.
Another tab changed the saved dispatch. Reopen this page before continuing.|تم تعديل خطة التوصيل المحفوظة في تبويب آخر. أعد فتح هذه الصفحة قبل المتابعة.
Could not save offline progress. Check device storage.|تعذّر حفظ التقدّم دون إنترنت. تحقّق من مساحة التخزين على الجهاز.
A different dispatch is already saved on this device. Reopen it before starting another.|توجد خطة توصيل أخرى محفوظة بالفعل على هذا الجهاز. أعد فتحها قبل بدء خطة أخرى.
Unsynced deliveries must be reconciled before replacing this checkpoint.|يجب مزامنة التوصيلات غير المزامنة قبل استبدال نقطة التوقف الحالية.
Saved progress changed during synchronization. Reopen the dispatch.|تغيّر التقدّم المحفوظ أثناء المزامنة. أعد فتح خطة التوصيل.
The saved sequence changed. Export your offline progress before continuing.|تغيّر ترتيب نقاط التوصيل المحفوظ. صدّر التقدّم المحفوظ دون إنترنت قبل المتابعة.
Saved route is incomplete.|المسار المحفوظ غير مكتمل.
Saved route geometry does not match the next stop.|المسار المحفوظ لا يتطابق مع موقع النقطة التالية.
No saved active dispatch.|لا توجد عملية توصيل نشطة ومحفوظة.
Open the app online first, optimize and start a dispatch to save it on this device. Wait until the offline map is ready. You can install the app from your browser or add it to your home screen. While offline, view your saved route and complete the next stops. New optimization, added or cancelled orders and live traffic need a connection. Completed stops synchronize in order when you reconnect. If synchronization cannot be recovered, export your saved progress before returning to the planner. Device storage may be cleared by the browser; save only fictional demo stops on a device you trust.|افتح التطبيق أولًا أثناء الاتصال بالإنترنت، وحسّن المسارات ثم ابدأ عملية التوصيل لحفظها على هذا الجهاز. انتظر حتى تصبح الخريطة جاهزة للاستخدام دون إنترنت. يمكنك تثبيت التطبيق من المتصفح أو إضافته إلى الشاشة الرئيسية. عند انقطاع الإنترنت، يمكنك عرض مسارك المحفوظ وإكمال النقاط التالية. يتطلب تحسين مسار جديد وإضافة الطلبات أو إلغاؤها وتحديث حركة المرور اتصالًا بالإنترنت. تتم مزامنة النقاط المكتملة بالترتيب عند عودة الاتصال. إذا تعذّر استئناف المزامنة، صدّر تقدّمك المحفوظ قبل العودة إلى التخطيط. قد يمسح المتصفح بيانات الجهاز؛ احفظ فقط نقاطًا تجريبية افتراضية على جهاز تثق به.
Not connected|غير متصل
Network connection unavailable.|الاتصال بالشبكة غير متاح.
Invalid server response.|استجابة الخادم غير صالحة.
Server temporarily unavailable.|الخادم غير متاح مؤقتًا.
Route is ready, but this device could not save it for offline use.|المسار جاهز، لكن تعذّر حفظه على هذا الجهاز للاستخدام دون إنترنت.
Connect to the internet to optimize a new route.|اتصل بالإنترنت لتحسين مسار جديد.
Offline · saved travel estimates; live traffic paused.|دون إنترنت · تقديرات زمن القيادة محفوظة؛ تحديث المرور المباشر متوقف.
Connect to the internet to plan your first dispatch.|اتصل بالإنترنت لتخطيط عملية التوصيل الأولى.
Saved route opened from this device. Connect to start a dispatch.|تم فتح المسار المحفوظ على هذا الجهاز. اتصل بالإنترنت لبدء التوصيل.
Offline or unsynced progress · live traffic and order changes are paused.|دون إنترنت أو هناك تقدّم بانتظار المزامنة · تحديثات المرور المباشرة وتعديل الطلبات متوقفة.
Saved travel estimates · await a fresh traffic update.|تقديرات زمن القيادة المحفوظة · بانتظار تحديث بيانات المرور.
Dispatch saved on this device. If server recovery fails, export offline progress.|تم حفظ عملية التوصيل على هذا الجهاز. إذا تعذّرت استعادة جلسة الخادم، صدّر التقدم المحفوظ دون اتصال.
Dispatch saved on this device. Complete stops even without a connection.|تم حفظ عملية التوصيل على هذا الجهاز. يمكنك إكمال النقاط حتى دون اتصال.
Dispatch started online. Offline storage is unavailable on this device.|بدأت عملية التوصيل عبر الإنترنت. التخزين دون إنترنت غير متاح على هذا الجهاز.
Offline storage is unavailable. Connect before completing a stop.|التخزين دون إنترنت غير متاح. اتصل بالإنترنت قبل إكمال نقطة.
Stop completed locally. Progress saved on this device.|تم إكمال النقطة محليًا وحفظ التقدّم على هذا الجهاز.
Dispatch session expired or the server restarted. Restore your saved checkpoint.|انتهت جلسة التوصيل أو أُعيد تشغيل الخادم. استعد نقطة التوقف المحفوظة.
This dispatch was ended. Export your offline progress.|تم إنهاء عملية التوصيل هذه. صدّر التقدّم المحفوظ دون إنترنت.
Too many active local dispatches. Try again shortly.|يوجد عدد كبير من عمليات التوصيل النشطة. حاول مجددًا بعد قليل.
Next delivery changed. Refresh before completing this stop.|تغيّرت نقطة التوصيل التالية. حدّث الحالة قبل إكمال هذه النقطة.
Invalid recovery checkpoint.|نقطة التوقف المخصصة للاستعادة غير صالحة.
Invalid or unavailable recovery checkpoint.|نقطة التوقف المخصصة للاستعادة غير صالحة أو غير متاحة.
Invalid recovery checkpoint size.|حجم بيانات نقطة التوقف المخصصة للاستعادة غير صالح.
Recovery checkpoint expired. Export your offline progress.|انتهت صلاحية نقطة التوقف المخصصة للاستعادة. صدّر التقدّم المحفوظ دون إنترنت.
Invalid recovery revision.|إصدار نقطة التوقف المخصصة للاستعادة غير صالح.
Server session expired. Export your saved offline progress.|انتهت جلسة الخادم. صدّر التقدّم المحفوظ دون إنترنت.
Saved delivery conflicts with server progress. Export your offline progress.|تتعارض نقطة توصيل محفوظة مع التقدّم على الخادم. صدّر التقدّم المحفوظ دون إنترنت.
Server route order changed. Local progress is preserved; retry or export it.|تغيّر ترتيب المسار على الخادم. تقدّمك المحلي محفوظ؛ أعد المحاولة أو صدّره.
Offline deliveries synchronized successfully.|تمت مزامنة نقاط التوصيل المكتملة دون إنترنت بنجاح.
Sync not completed|لم تكتمل المزامنة
Discard this dispatch and its unsynced completions? Export progress first if you need to keep it.|هل تريد حذف عملية التوصيل هذه والنقاط المكتملة غير المزامنة؟ صدّر التقدّم أولًا إذا كنت تحتاج إلى الاحتفاظ به.
Saved dispatch opened. Checking server progress.|تم فتح عملية التوصيل المحفوظة. جارٍ التحقّق من التقدّم على الخادم.
Saved dispatch opened offline. You can complete the next stops.|تم فتح عملية التوصيل المحفوظة دون إنترنت. يمكنك إكمال النقاط التالية.
Offline dispatch|التوصيل دون إنترنت
Install app|تثبيت التطبيق
Install OptiMile|تثبيت OptiMile
iPhone or iPad|آيفون أو آيباد
Open this site in Safari, tap Share, choose Add to Home Screen, then tap Add.|افتح الموقع في Safari، واضغط مشاركة، ثم اختر إضافة إلى الشاشة الرئيسية واضغط إضافة.
Android or desktop|أندرويد أو الكمبيوتر
Open the browser menu and choose Install app or Add to Home Screen, if available.|افتح قائمة المتصفح واختر تثبيت التطبيق أو إضافة إلى الشاشة الرئيسية، إن كان الخيار متاحًا.
Open OptiMile online first. Wait until the offline map is ready, then optimize and start a dispatch before disconnecting.|افتح OptiMile أولًا أثناء الاتصال بالإنترنت. انتظر حتى تصبح الخريطة دون اتصال جاهزة، ثم حسّن المسارات وابدأ التوصيل قبل فصل الإنترنت.
Done|تم
On iPhone or iPad: open OptiMile in Safari, tap Share, choose Add to Home Screen, then tap Add. On Android or desktop, use the browser's Install app or Add to Home Screen option if available.|على آيفون أو آيباد: افتح OptiMile في Safari، واضغط مشاركة، ثم اختر إضافة إلى الشاشة الرئيسية واضغط إضافة. على أندرويد أو الكمبيوتر استخدم خيار تثبيت التطبيق أو إضافة إلى الشاشة الرئيسية في المتصفح إن كان متاحًا.
Sync now|مزامنة الآن
Synchronize now|مزامنة الآن
Download progress|تنزيل التقدّم
Export progress|تصدير التقدّم
Resume dispatch|استئناف التوصيل
Reconnect to sync|أعد الاتصال لإتمام المزامنة
Local progress saved|تم حفظ التقدّم محليًا
Sync pending|بانتظار المزامنة
Syncing…|جارٍ المزامنة…
Synced|تمت المزامنة
`.trim().split("\n");

  const dictionary = new Map(entries.map(line => {
    const split = line.lastIndexOf("|");
    return [line.slice(0, split), line.slice(split + 1)];
  }));
  const rules = [
    [/^Cairo demo (\d+) · (\d+) stops$/, (_, a,b) => `مثال القاهرة ${a} · ${b} نقطة`],
    [/^Vehicle (\d+) \(L\)$/, (_, a) => `المركبة ${a} (لتر)`],
    [/^Vehicle (\d+) checkpoint$/, (_, a) => `نقطة توقف المركبة ${a}`],
    [/^Vehicle (\d+)$/, (_, a) => `المركبة ${a}`],
    [/^([\d,.]+|—) parcels?$/, (_, a) => `${a} طرد`],
    [/^Show (.+) on map$/, (_, a) => `عرض ${a} على الخريطة`],
    [/^Move (.+)$/, (_, a) => `نقل ${a}`],
    [/^Remove (M\d+)$/, (_, a) => `إزالة ${a}`],
    [/^(.+) (packages|volume|largest|start|end)$/, (_, a,b) =>
      `${a} - ${{packages:"الطرود",volume:"الحجم",largest:"أكبر طرد",start:"البداية",end:"النهاية"}[b]}`],
    [/^Delete "(.+)" from this browser\?$/, (_, a) => `هل تريد حذف «${a}» من هذا المتصفح؟`],
    [/^Refresh in (\d+)s$/, (_, a) => `التحديث خلال ${a} ث`],
    [/^Last update (.+)$/, (_, a) => `آخر تحديث ${a}`],
    [/^Next(?: update)? in (\d+) min$/, (_, a) => `التحديث التالي خلال ${a} د`],
    [/^Next #(\d+)$/, (_, a) => `التالية رقم ${a}`],
    [/^([\d,.]+) delivery sequences changed$/, (_, a) => `تغيّر ترتيب التوصيل في ${a} مركبة`],
    [/^([\d,.]+) vehicle stop orders changed\.$/, (_, a) => `تغيّر ترتيب نقاط التوصيل في ${a} مركبة.`],
    [/^([\d,.]+)\/([\d,.]+) probes$/, (_, a,b) => `${a}/${b} قياس مرور`],
    [/^([\d,.]+) matched directed edges$/, (_, a) => `${a} مقطع طريق مطابق`],
    [/^([\d,.]+)× within area$/, (_, a) => `معامل ${a}× داخل المنطقة`],
    [/^(.+) estimated added delay$/, (_, a) => `تأخير إضافي مقدّر: ${translate(a)}`],
    [/^([\d,.]+) stops selected$/, (_, a) => `تم اختيار ${a} نقطة`],
    [/^([\d,.]+) delivery stops?$/, (_, a) => `${a} نقطة توصيل`],
    [/^([\d,.]+) \/ ([\d,.]+) stops$/, (_, a,b) => `${a} / ${b} نقطة`],
    [/^([\d,.]+) stops$/, (_, a) => `${a} نقطة`],
    [/^([\d,.]+) unsynced completions$/, (_, a) => `${a} نقطة مكتملة بانتظار المزامنة`],
    [/^([\d,.]+) pending$/, (_, a) => `${a} متبقية`],
    [/^([\d,.]+) remaining$/, (_, a) => `${a} متبقية`],
    [/^([\d,.]+) completed$/, (_, a) => `${a} مكتملة`],
    [/^([\d,.]+) cancelled$/, (_, a) => `${a} ملغاة`],
    [/^([\d,.]+) L free$/, (_, a) => `${a} لتر متاح`],
    [/^([\d,.]+) L$/, (_, a) => `${a} لتر`],
    [/^([\d,.]+) EGP$/, (_, a) => `${a} ج.م`],
    [/^([\d,.]+)% capacity$/, (_, a) => `${a}٪ من السعة`],
    [/^([\d,.]+|—) packages$/, (_, a) => `${a} طرد`],
    [/^([\d,.]+) min service$/, (_, a) => `${a} د للتسليم`],
    [/^([\d,.]+) min$/, (_, a) => `${a} د`],
    [/^([\d,.]+) km$/, (_, a) => `${a} كم`],
    [/^(±?[\d,.]+) m$/, (_, a) => `${a} م`],
    [/^(\d+)h (\d+)m$/, (_, a,b) => `${a} س ${b} د`],
    [/^(\d+)m$/, (_, a) => `${a} د`],
    [/^(.+) drive$/, (_, a) => `القيادة: ${translate(a)}`],
    [/^(.+) complete$/, (_, a) => `الانتهاء: ${translate(a)}`],
    [/^Free capacity (.+)$/, (_, a) => `السعة المتاحة ${translate(a)}`],
    [/^Checkpoint (.+)$/, (_, a) => `نقطة التوقف ${a}`],
    [/^Expected finish (.+)$/, (_, a) => `الانتهاء المتوقع ${a}`],
    [/^sequence (.+)$/, (_, a) => `الترتيب ${a}`],
    [/^ETA (.+)$/, (_, a) => `الوصول المتوقع ${a}`],
    [/^Window (.+)$/, (_, a) => `النافذة الزمنية ${a}`],
    [/^Depot: (.+)$/, (_, a) => `المستودع: ${a}`],
    [/^Synthetic reference saving: ([\d,.\-]+)% vs simulated driver\.$/, (_, a) => `التوفير مقارنة بالسائق الافتراضي: ${a}٪.`],
    [/^([^:]+): enter valid parcels and volumes \(largest parcel cannot exceed total\)\.$/, (_, a) => `${a}: أدخل عددًا وأحجامًا صالحة للطرود (لا يجوز أن يتجاوز حجم أكبر طرد الحجم الإجمالي).`],
    [/^([^:]+): enter both local window times with closing after opening\.$/, (_, a) => `${a}: أدخل وقتي النافذة المحلية بحيث تأتي النهاية بعد البداية.`],
    [/^([^:]+): delivery window closes before departure\.$/, (_, a) => `${a}: تنتهي نافذة التوصيل قبل الانطلاق.`],
    [/^Delivery volume needs ([\d,.]+) L, but the fleet has only ([\d,.]+) L\.$/, (_, a,b) => `تحتاج التوصيلات إلى ${a} لتر، بينما سعة الأسطول المتاحة ${b} لتر فقط.`],
    [/^Stop (.+) needs ([\d,.]+) L, but the largest vehicle has only ([\d,.]+) L\.$/, (_, a,b,c) => `تحتاج نقطة التوصيل ${a} إلى ${b} لتر، بينما سعة أكبر مركبة ${c} لتر فقط.`],
    [/^CSV requires: (.+)$/, (_, a) => `يتطلب ملف CSV الحقول: ${a}`],
    [/^Unexpected extra value on CSV row (\d+)\.$/, (_, a) => `قيمة إضافية غير متوقعة في صف CSV رقم ${a}.`],
    [/^CSV row (\d+): (.+)$/, (_, a,b) => `صف CSV رقم ${a}: ${translate(b)}`],
    [/^(Vehicle \d+) cannot carry the remaining parcels with its configured capacity\.$/, (_, a) => `لا تستطيع ${translate(a)} حمل الطرود المتبقية بالسعة المحددة لها.`],
  ];

  function translate(source) {
    const clean = source.trim().replace(/\s+/g, " ");
    if (!clean) return source;
    if (dictionary.has(clean)) return dictionary.get(clean);
    for (const [pattern, render] of rules) {
      const match = clean.match(pattern);
      if (match) return render(...match);
    }
    if (clean.includes(" · ")) {
      const parts = clean.split(" · ");
      return parts.map(part => {
        if (part === "ready") return "جاهز";
        if (part === "completed") return "مكتملة";
        return translate(part);
      }).join(" · ");
    }
    // Several presentation messages concatenate complete sentences. Do not
    // tokenize arbitrary text or change identifiers/paths or numeric decimals.
    const parts = clean.split(/(?<=[.!?]) (?=[A-Z])/);
    if (parts.length > 1) {
      const localized = parts.map(translate);
      if (localized.some((p, i) => p !== parts[i])) return localized.join(" ");
    }
    return source;
  }

  let language = "en";
  try { if (localStorage.getItem("optimile-language") === "ar") language = "ar"; } catch {}
  const t = source => language === "ar" && typeof source === "string" ? translate(source) : source;
  const originals = new WeakMap();
  const originalAttrs = new WeakMap();
  // Never translate customer labels, input values, raw map names/attribution,
  // or the delivery ID column. Keep form submit values canonical.
  const noTranslate = [
    "[data-no-translate]", "#language", "script", "style", "textarea", "pre", "code",
    "[contenteditable]", ".local-map-label", ".leaflet-control-attribution",
    ".map-pin", ".saved-title", "#stops-table td:nth-child(3)",
    "#dynamic-table td:nth-child(3)", "#draft-table td:first-child"
  ].join(",");
  const attributes = ["title", "aria-label", "placeholder", "alt", "data-label"];

  function localized(original) {
    if (language === "en") return original;
    const text = translate(original);
    if (text === original) return original;
    // Preserve indentation and leading/trailing whitespace in label text nodes.
    return (original.match(/^\s*/)?.[0] || "") + text +
      (original.match(/\s*$/)?.[0] || "");
  }
  function updateText(node) {
    if (!node.parentElement || node.parentElement.closest(noTranslate)) return;
    const previous = originals.get(node);
    const original = previous && node.data === previous.rendered ? previous.original : node.data;
    const rendered = localized(original);
    originals.set(node, { original, rendered });
    if (node.data !== rendered) node.data = rendered;
  }
  function updateAttribute(element, name) {
    if (!element.hasAttribute(name) || element.closest(noTranslate)) return;
    // Marker titles can contain externally supplied stop IDs; translate only
    // their known UI phrasing. The supplied identifier remains untouched.
    let records = originalAttrs.get(element);
    if (!records) originalAttrs.set(element, records = new Map());
    const current = element.getAttribute(name);
    const previous = records.get(name);
    const original = previous && previous.rendered === current ? previous.original : current;
    const rendered = localized(original);
    records.set(name, { original, rendered });
    if (current !== rendered) element.setAttribute(name, rendered);
  }
  function updateElement(element) {
    if (element.closest(noTranslate)) return;
    if (element.tagName === "OPTION" && !element.hasAttribute("value")) {
      // Native selects historically use their text as the value. Freeze the
      // original before localization so application logic never sees Arabic.
      element.value = element.textContent;
    }
    for (const name of attributes) updateAttribute(element, name);
  }
  function updateTree(node) {
    if (node.nodeType === Node.TEXT_NODE) { updateText(node); return; }
    if (node.nodeType !== Node.ELEMENT_NODE || node.closest(noTranslate)) return;
    updateElement(node);
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(child) {
        if (child.nodeType === Node.ELEMENT_NODE && child.matches(noTranslate))
          return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    let child;
    while ((child = walker.nextNode())) {
      if (child.nodeType === Node.TEXT_NODE) updateText(child);
      else updateElement(child);
    }
  }
  let observer;
  function applyLanguage() {
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
    document.documentElement.dataset.language = language;
    const button = document.getElementById("language");
    if (button) {
      button.textContent = language === "ar" ? "English" : "العربية";
      button.setAttribute("lang", language === "ar" ? "en" : "ar");
      button.setAttribute("aria-label", language === "ar" ? "Switch to English" : "التبديل إلى العربية");
      button.title = language === "ar" ? "Switch to English" : "التبديل إلى العربية";
    }
    if (document.documentElement) updateTree(document.documentElement);
    try { localStorage.setItem("optimile-language", language); } catch {}
    window.dispatchEvent(new CustomEvent("optimile-language-change", { detail: { language } }));
  }
  function setLanguage(value) {
    if (value !== "en" && value !== "ar") return;
    language = value;
    applyLanguage();
  }
  function init() {
    applyLanguage();
    const button = document.getElementById("language");
    button?.addEventListener("click", () => setLanguage(language === "ar" ? "en" : "ar"));
    observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === "characterData") updateText(record.target);
        else if (record.type === "attributes") updateAttribute(record.target, record.attributeName);
        else for (const node of record.addedNodes) updateTree(node);
      }
    });
    observer.observe(document.documentElement, {
      childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: attributes
    });
  }

  window.OptiI18n = Object.freeze({
    t, setLanguage, get language() { return language; },
    addTranslations(mapping) {
      for (const [original, localized] of Object.entries(mapping)) dictionary.set(original, localized);
      if (document.body) applyLanguage();
    }
  });
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else init();
})();
