package onix.ru.calls

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.security.KeyStore
import java.util.concurrent.Executors
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec


object CallState {
 private var answerId:String?=null
 private var answerUntil=0L
 @Synchronized private fun rememberAnswer(id:String) {
  answerId=id
  answerUntil=android.os.SystemClock.elapsedRealtime()+45000L
 }
 @Synchronized fun consumeAnswer(id:String):Boolean {
  if(answerId!=id)return false
  answerId=null
  return android.os.SystemClock.elapsedRealtime()<answerUntil
 }
 val executor = Executors.newCachedThreadPool()
 private const val KEY = "fenix.call.session"
 private fun prefs(c:Context) = c.getSharedPreferences("fenix.calls",Context.MODE_PRIVATE)
 private fun key(): SecretKey {
  val store=KeyStore.getInstance("AndroidKeyStore").apply{load(null)}
  (store.getKey(KEY,null) as? SecretKey)?.let{return it}
  return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore").apply{
   init(KeyGenParameterSpec.Builder(KEY,KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
  }.generateKey()
 }
 fun configure(c:Context,api:String,token:String,user:String) {
  val cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.ENCRYPT_MODE,key())
  val value=JSONObject().put("api",api.trimEnd('/')).put("token",token).put("user",user).toString()
  prefs(c).edit().putString("session",Base64.encodeToString(cipher.iv+cipher.doFinal(value.toByteArray()),Base64.NO_WRAP)).apply()
 }
 fun clear(c:Context) { prefs(c).edit().remove("session").apply();CallNotifications.dismiss(c,null);c.stopService(Intent(c,CallSessionService::class.java)) }
 private fun session(c:Context):JSONObject? { return try {
  val bytes=Base64.decode(prefs(c).getString("session",null)?:return null,Base64.NO_WRAP)
  val cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.DECRYPT_MODE,key(),GCMParameterSpec(128,bytes.copyOfRange(0,12)))
  JSONObject(String(cipher.doFinal(bytes.copyOfRange(12,bytes.size))))
 } catch(e:Exception){null} }
 fun request(c:Context,id:String,action:String?=null):JSONObject {
  require(id.matches(Regex("[A-Za-z0-9_-]{1,100}")))
  val auth=session(c)?:throw IllegalStateException("Нет активного аккаунта")
  val endpoint=auth.getString("api")
  require(endpoint.startsWith("https://") || (onix.ru.BuildConfig.DEBUG && endpoint.startsWith("http://127.0.0.1:")))
  val connection=URL(endpoint+"/v1/calls/"+id+(action?.let{"/"+it}?:"")).openConnection() as HttpURLConnection
  try {
   connection.connectTimeout=4000;connection.readTimeout=4000
   connection.setRequestProperty("Authorization","Bearer "+auth.getString("token"))
   if(action!=null)connection.requestMethod="POST"
   if(connection.responseCode !in 200..299)throw IllegalStateException("Сервер не подтвердил действие")
   return JSONObject(connection.inputStream.bufferedReader().use{it.readText()})
  } finally {connection.disconnect()}
 }
 fun receive(c:Context,data:Map<String,String>) {
  val id=data["callId"]?:return
  if(data["type"]=="call.dismiss") {CallNotifications.dismiss(c,id);return}
  if(data["type"]!="call.incoming")return
  val expires=data["expiresAt"]?.toLongOrNull()?:return
  if(expires<=System.currentTimeMillis())return
  try {
   val call=request(c,id)
   if(call.optString("status")=="ringing" && call.optString("operatorId")==session(c)?.optString("user"))
    CallNotifications.show(c,id,call.optString("clientName","Клиент"),call.optString("kind","audio"),expires)
  }catch(_:Exception){  }
 }
 fun open(c:Context,id:String,answer:Boolean=false,active:Boolean=false) {
  if(answer)rememberAnswer(id)
  if(answer || active)CallNotifications.dismiss(c,id)
  val uri="onix://"+(if(active)"call/" else "incoming/")+Uri.encode(id)+(if(answer)"?answer=1" else if(active)"?kind="+prefs(c).getString("activeKind","audio")+"&peer="+Uri.encode(prefs(c).getString("activePeer","Феникс")) else "")
  val intent=Intent(Intent.ACTION_VIEW,Uri.parse(uri)).setPackage(c.packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
  c.startActivity(intent)
 }
}
