package onix.ru.calls

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class CallActionReceiver:BroadcastReceiver(){
 override fun onReceive(context:Context,intent:Intent){
  val id=intent.getStringExtra("callId")?:return
  val action=intent.action
  if(action!="decline" && action!="end")return
  val pending=goAsync()
  CallState.executor.execute{try {
   CallState.request(context,id,if(action=="decline")"decline" else "end")
   CallNotifications.dismiss(context,id)
   if(action=="end"){
    CallRuntimeModule.emit("ended",id)
    if(CallSessionService.callId==id)context.stopService(Intent(context,CallSessionService::class.java))
   }
  }catch(_:Exception){
   // Keep the ongoing notification if the server could not confirm hangup.
   // The user can reopen the call and retry; never silently leave billing running.
   if(action=="decline")CallNotifications.dismiss(context,id)
  }finally{pending.finish()}}
 }
}
