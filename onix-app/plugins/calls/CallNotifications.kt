package onix.ru.calls

import android.app.*
import android.content.*
import android.media.AudioAttributes
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.app.Person

object CallNotifications {
 const val INCOMING_CHANNEL="fenix_incoming_v2"
 const val ACTIVE_CHANNEL="fenix_active_calls"
 const val INCOMING_ID=7401
 const val ACTIVE_ID=7402
 private val handler=Handler(Looper.getMainLooper())
 private fun prefs(c:Context)=c.getSharedPreferences("fenix.calls",Context.MODE_PRIVATE)
 fun pending(c:Context)=prefs(c).getString("pending",null)
 fun channels(c:Context) {
  val nm=c.getSystemService(NotificationManager::class.java)
  nm.createNotificationChannel(NotificationChannel(INCOMING_CHANNEL,"Входящие звонки",NotificationManager.IMPORTANCE_HIGH).apply{
   description="Звонок специалисту, в том числе на заблокированном экране"
   lockscreenVisibility=Notification.VISIBILITY_PUBLIC
   setSound(android.provider.Settings.System.DEFAULT_RINGTONE_URI,AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).build())
   enableVibration(true);vibrationPattern=longArrayOf(0,700,500,700)
  })
  nm.createNotificationChannel(NotificationChannel(ACTIVE_CHANNEL,"Текущий разговор",NotificationManager.IMPORTANCE_LOW).apply{setSound(null,null);enableVibration(false);lockscreenVisibility=Notification.VISIBILITY_PUBLIC})
 }
 private fun action(c:Context,id:String,action:String):PendingIntent = PendingIntent.getBroadcast(c,(id+action).hashCode(),Intent(c,CallActionReceiver::class.java).setAction(action).setData(Uri.parse("fenix-action://"+id+"/"+action)).putExtra("callId",id),PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
 fun openIntent(c:Context,id:String,answer:Boolean=false,active:Boolean=false):PendingIntent {
  
  val intent=Intent(c,IncomingCallActivity::class.java).setData(Uri.parse("fenix-call://"+id+"?answer="+answer+"&active="+active)).putExtra("callId",id).putExtra("answer",answer).putExtra("active",active).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
  return PendingIntent.getActivity(c,(id+answer+active).hashCode(),intent,PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
 }
 @Synchronized fun show(c:Context,id:String,name:String,kind:String,expires:Long) {
  if(expires<=System.currentTimeMillis() || CallSessionService.callId==id || prefs(c).getLong("dismissed_"+id,0)>0)return
  if(pending(c)==id)return
  if(pending(c)!=null)dismiss(c,null)
  channels(c)
  prefs(c).edit().putString("pending",id).putString("peer",name).putString("kind",kind).putLong("expires",expires).apply()
  val person=Person.Builder().setName(name.ifBlank{"Клиент"}).setImportant(true).build()
  val decline=action(c,id,"decline")
  val answer=openIntent(c,id,true)
  val n=NotificationCompat.Builder(c,INCOMING_CHANNEL).setSmallIcon(android.R.drawable.sym_call_incoming)
   .setContentTitle(name).setContentText(if(kind=="video")"Входящий видеозвонок Феникс" else "Входящий звонок Феникс")
   .setCategory(NotificationCompat.CATEGORY_CALL).setPriority(NotificationCompat.PRIORITY_MAX).setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
   .setStyle(NotificationCompat.CallStyle.forIncomingCall(person,decline,answer).setIsVideo(kind=="video"))
   .setContentIntent(openIntent(c,id)).setFullScreenIntent(openIntent(c,id),true).setOngoing(true).setAutoCancel(false).setTimeoutAfter(expires-System.currentTimeMillis()).build()
  n.flags=n.flags or Notification.FLAG_INSISTENT
  try {c.getSystemService(NotificationManager::class.java).notify(INCOMING_ID,n)}catch(_:SecurityException){}
  handler.postDelayed({if(pending(c)==id)dismiss(c,id)},expires-System.currentTimeMillis())
 }
 @Synchronized fun dismiss(c:Context,id:String?) {
  if(id!=null)prefs(c).edit().putLong("dismissed_"+id,System.currentTimeMillis()).apply()
  val current=pending(c)
  if(id==null || current==null || current==id){
   prefs(c).edit().remove("pending").apply()
   c.getSystemService(NotificationManager::class.java).cancel(INCOMING_ID)
   if(current!=null)c.getSystemService(android.os.Vibrator::class.java)?.cancel()
  }
  
  val cutoff=System.currentTimeMillis()-3600000
  val editor=prefs(c).edit();prefs(c).all.filter{it.key.startsWith("dismissed_") && (it.value as? Long ?:0)<cutoff}.forEach{editor.remove(it.key)};editor.apply()
 }
 fun ongoing(c:Context,id:String,name:String):Notification {
  channels(c)
  return NotificationCompat.Builder(c,ACTIVE_CHANNEL).setSmallIcon(android.R.drawable.sym_call_outgoing).setContentTitle(name.ifBlank{"Феникс"}).setContentText("Разговор продолжается · можно выключить экран")
   .setCategory(NotificationCompat.CATEGORY_CALL).setVisibility(NotificationCompat.VISIBILITY_PUBLIC).setOngoing(true).setOnlyAlertOnce(true).setSilent(true)
   .setStyle(NotificationCompat.CallStyle.forOngoingCall(Person.Builder().setName(name.ifBlank{"Феникс"}).build(),action(c,id,"end")))
   .setContentIntent(openIntent(c,id,active=true)).build()
 }
}
