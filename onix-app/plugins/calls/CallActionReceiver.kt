package onix.ru.calls

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class CallActionReceiver:BroadcastReceiver(){
 override fun onReceive(context:Context,intent:Intent){
  val id=intent.getStringExtra("callId")?:return
  val action=intent.action
  if(action!="decline" && action!="end")return
  CallNotifications.dismiss(context,id)
  val pending=goAsync()
  CallState.executor.execute{try {
   CallState.request(context,id,if(action=="decline")"decline" else "end")
   if(action=="end"){
    CallRuntimeModule.emit("ended",id)
    if(CallSessionService.callId==id)context.stopService(Intent(context,CallSessionService::class.java))
   }
  }catch(_:Exception){}finally{pending.finish()}}
 }
}
