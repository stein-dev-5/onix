package onix.ru.calls

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.os.*
import android.view.Gravity
import android.view.WindowManager
import android.widget.*

/** Native lock-screen entry: it works even when the React runtime is not running. */
class IncomingCallActivity:Activity(){
 private val handler=Handler(Looper.getMainLooper())
 private var id=""
 override fun onCreate(savedInstanceState:Bundle?){super.onCreate(savedInstanceState);show(intent)}
 override fun onNewIntent(intent:Intent){super.onNewIntent(intent);setIntent(intent);show(intent)}
 private fun show(intent:Intent){
  id=intent.getStringExtra("callId")?:run{finish();return}
  if(intent.getBooleanExtra("active",false)) {CallState.open(this,id,active=true);finish();return}
  if(intent.getBooleanExtra("answer",false)) {CallState.open(this,id,answer=true);finish();return}
  if(CallNotifications.pending(this)!=id){finish();return}
  if(Build.VERSION.SDK_INT>=27){setShowWhenLocked(true);setTurnScreenOn(true)}
  else window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON)
  window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
  val prefs=getSharedPreferences("fenix.calls",MODE_PRIVATE)
  val name=prefs.getString("peer","Клиент")?:"Клиент"
  val root=LinearLayout(this).apply{orientation=LinearLayout.VERTICAL;gravity=Gravity.CENTER;setPadding(36,70,36,70);setBackgroundColor(Color.rgb(51,51,49))}
  fun label(text:String,size:Float,color:Int)=TextView(this).apply{this.text=text;textSize=size;setTextColor(color);gravity=Gravity.CENTER;setPadding(0,16,0,16)}
  root.addView(label(if(prefs.getString("kind","")=="video")"Входящий видеозвонок" else "Входящий звонок",18f,Color.LTGRAY))
  root.addView(label(name,32f,Color.WHITE));root.addView(label("Феникс",20f,Color.LTGRAY))
  val buttons=LinearLayout(this).apply{gravity=Gravity.CENTER;setPadding(0,70,0,0)}
  val decline=Button(this).apply{text="Отклонить";setTextColor(Color.WHITE);backgroundTintList=android.content.res.ColorStateList.valueOf(Color.rgb(173,89,75));setOnClickListener{sendBroadcast(Intent(this@IncomingCallActivity,CallActionReceiver::class.java).setAction("decline").putExtra("callId",this@IncomingCallActivity.id));CallNotifications.dismiss(this@IncomingCallActivity,this@IncomingCallActivity.id);finish()}}
  val answer=Button(this).apply{text="Ответить";setTextColor(Color.WHITE);backgroundTintList=android.content.res.ColorStateList.valueOf(Color.rgb(52,81,69));setOnClickListener{CallState.open(this@IncomingCallActivity,this@IncomingCallActivity.id,answer=true);finish()}}
  buttons.addView(decline,LinearLayout.LayoutParams(0,64.dp,1f).apply{marginEnd=10.dp});buttons.addView(answer,LinearLayout.LayoutParams(0,64.dp,1f).apply{marginStart=10.dp})
  root.addView(buttons);setContentView(root)
  handler.removeCallbacksAndMessages(null)
  handler.post(object:Runnable{override fun run(){if(CallNotifications.pending(this@IncomingCallActivity)!=id)finish() else handler.postDelayed(this,500)}})
 }
 private val Int.dp:Int get()=(this*resources.displayMetrics.density).toInt()
 override fun onDestroy(){handler.removeCallbacksAndMessages(null);super.onDestroy()}
}
