package onix.ru.apkupdater

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.AudioDeviceInfo
import android.os.Build
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/** Audio routing is a real device operation, not just a UI toggle. */
class CallAudioModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
 private val audio get() = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
 private var originalMode: Int? = null
 private var originalSpeaker = false
 private var focus: AudioFocusRequest? = null
 override fun getName() = "CallAudio"
 @ReactMethod fun start(speaker: Boolean, promise: Promise) {
  try {
   val manager=audio
   if(originalMode==null){originalMode=manager.mode;originalSpeaker=manager.isSpeakerphoneOn}
   if(Build.VERSION.SDK_INT>=26 && focus==null){
    focus=AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
     .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
     .setOnAudioFocusChangeListener { }.build()
    manager.requestAudioFocus(focus!!)
   }
   manager.mode=AudioManager.MODE_IN_COMMUNICATION
   route(speaker);promise.resolve(true)
  }catch(e:Exception){promise.reject("audio_start",e.message,e)}
 }
 private fun route(speaker:Boolean){
  val manager=audio
  if(Build.VERSION.SDK_INT>=31){
   val preferred=if(speaker) AudioDeviceInfo.TYPE_BUILTIN_SPEAKER else AudioDeviceInfo.TYPE_BUILTIN_EARPIECE
   val device=manager.availableCommunicationDevices.firstOrNull{it.type==preferred}
   if(device!=null){if(!manager.setCommunicationDevice(device))throw IllegalStateException("Не удалось переключить аудиовыход")}
   else {manager.clearCommunicationDevice();manager.isSpeakerphoneOn=speaker}
  }else manager.isSpeakerphoneOn=speaker
 }
 @ReactMethod fun setSpeaker(speaker:Boolean,promise:Promise){try{route(speaker);promise.resolve(true)}catch(e:Exception){promise.reject("audio_route",e.message,e)}}
 @ReactMethod fun stop(promise:Promise){
  try{val manager=audio;if(originalMode!=null){if(Build.VERSION.SDK_INT>=31)manager.clearCommunicationDevice();manager.isSpeakerphoneOn=originalSpeaker;manager.mode=originalMode!!;originalMode=null};if(Build.VERSION.SDK_INT>=26){focus?.let{manager.abandonAudioFocusRequest(it)};focus=null};promise.resolve(true)}catch(e:Exception){promise.reject("audio_stop",e.message,e)}
 }
}
