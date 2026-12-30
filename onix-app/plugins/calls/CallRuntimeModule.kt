package onix.ru.calls

import android.app.NotificationManager
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.*
import com.facebook.react.modules.core.DeviceEventManagerModule

class CallRuntimeModule(private val context:ReactApplicationContext):ReactContextBaseJavaModule(context){
 companion object {
  private var react:ReactApplicationContext?=null
  fun emit(type:String,id:String){react?.let{if(it.hasActiveReactInstance())it.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit("fenixCall",Arguments.createMap().apply{putString("type",type);putString("callId",id)})}}
 }
 init{react=context}
 override fun getName()="CallRuntime"
 @ReactMethod fun consumeAnswer(id:String,promise:Promise){promise.resolve(CallState.consumeAnswer(id))}
 @ReactMethod fun configure(api:String,token:String,user:String,promise:Promise){try{CallState.configure(context,api,token,user);CallNotifications.channels(context);promise.resolve(true)}catch(e:Exception){promise.reject("call_session",e)}}
 @ReactMethod fun clear(promise:Promise){CallState.clear(context);promise.resolve(true)}
 @ReactMethod fun start(id:String,peer:String,video:Boolean,promise:Promise){try{ContextCompat.startForegroundService(context,Intent(context,CallSessionService::class.java).putExtra("callId",id).putExtra("peer",peer).putExtra("kind",if(video)"video" else "audio"));promise.resolve(true)}catch(e:Exception){promise.reject("call_background",e)}}
 @ReactMethod fun stop(id:String,promise:Promise){if(CallSessionService.callId==id)context.stopService(Intent(context,CallSessionService::class.java));promise.resolve(true)}
 @ReactMethod fun showIncoming(id:String,peer:String,kind:String,expires:Double,promise:Promise){CallNotifications.show(context,id,peer,kind,expires.toLong());promise.resolve(true)}
 @ReactMethod fun dismiss(id:String,promise:Promise){CallNotifications.dismiss(context,id);promise.resolve(true)}
 @ReactMethod fun lockScreen(show:Boolean){context.runOnUiQueueThread{context.currentActivity?.let{if(Build.VERSION.SDK_INT>=27){it.setShowWhenLocked(show);it.setTurnScreenOn(show)}}}}
 @ReactMethod fun permissions(promise:Promise){val nm=context.getSystemService(NotificationManager::class.java);promise.resolve(Arguments.createMap().apply{putBoolean("notifications",nm.areNotificationsEnabled());putBoolean("fullScreen",Build.VERSION.SDK_INT<34 || nm.canUseFullScreenIntent())})}
 @ReactMethod fun openCallSettings(){val full=Build.VERSION.SDK_INT>=34 && context.getSystemService(NotificationManager::class.java).areNotificationsEnabled();val action=if(full)Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT else Settings.ACTION_APP_NOTIFICATION_SETTINGS;val intent=Intent(action).apply{if(full)data=Uri.parse("package:"+context.packageName) else putExtra(Settings.EXTRA_APP_PACKAGE,context.packageName);addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)};context.startActivity(intent)}
 @ReactMethod fun moveToBackground(){context.runOnUiQueueThread{context.currentActivity?.moveTaskToBack(true)}}
 @ReactMethod fun addListener(name:String){}
 @ReactMethod fun removeListeners(count:Int){}
 override fun invalidate(){if(react===context)react=null;super.invalidate()}
}
