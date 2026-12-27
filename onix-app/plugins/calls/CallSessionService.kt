package onix.ru.calls

import android.Manifest
import android.app.Service
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.*
import androidx.core.content.ContextCompat


class CallSessionService:Service() {
 companion object { @Volatile var callId:String?=null }
 private var wake:PowerManager.WakeLock?=null
 private val handler=Handler(Looper.getMainLooper())
 private val poll=object:Runnable {override fun run(){
  val id=callId?:return
  CallState.executor.execute {try{
   val call=CallState.request(this@CallSessionService,id)
   if(call.optString("status") !in listOf("active","ringing")) {
    CallRuntimeModule.emit("ended",id)
    handler.post{if(callId==id)stopSelf()}
   }
  }catch(_:Exception){} }
  handler.postDelayed(this,5000)
 }}
 override fun onBind(intent:Intent?)=null
 override fun onStartCommand(intent:Intent?,flags:Int,startId:Int):Int {
  val id=intent?.getStringExtra("callId")?:run{stopSelf();return START_NOT_STICKY}
  val peer=intent.getStringExtra("peer")?:"Феникс"
  try {
   check(ContextCompat.checkSelfPermission(this,Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED)
   val notification=CallNotifications.ongoing(this,id,peer)
   if(Build.VERSION.SDK_INT>=30) {
    var types=ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
    if(intent.getStringExtra("kind")=="video" && ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED)
     types=types or ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA
    startForeground(CallNotifications.ACTIVE_ID,notification,types)
   }
   else startForeground(CallNotifications.ACTIVE_ID,notification)
   callId=id
   getSharedPreferences("fenix.calls",MODE_PRIVATE).edit().putString("activePeer",peer).putString("activeKind",intent.getStringExtra("kind")?:"audio").apply()
   CallNotifications.dismiss(this,id)
   if(wake==null)wake=(getSystemService(POWER_SERVICE) as PowerManager).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"fenix:conversation").apply{setReferenceCounted(false);acquire()}
   handler.removeCallbacks(poll);handler.postDelayed(poll,5000)
  }catch(e:Exception){CallRuntimeModule.emit("error",id);stopSelf()}
  return START_NOT_STICKY
 }
 override fun onDestroy(){handler.removeCallbacksAndMessages(null);wake?.let{if(it.isHeld)it.release()};wake=null;callId=null;stopForeground(STOP_FOREGROUND_REMOVE);super.onDestroy()}
}
