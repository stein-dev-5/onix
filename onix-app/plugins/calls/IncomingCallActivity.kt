package onix.ru.calls

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.os.*
import android.view.Gravity
import android.view.WindowManager
import android.widget.*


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
  val video=prefs.getString("kind","")=="video"
  val root=LinearLayout(this).apply{
   orientation=LinearLayout.VERTICAL
   gravity=Gravity.CENTER_HORIZONTAL
   setPadding(16.dp,56.dp,16.dp,64.dp)
   background=android.graphics.drawable.GradientDrawable(android.graphics.drawable.GradientDrawable.Orientation.TOP_BOTTOM,
    intArrayOf(Color.parseColor("#473b35"),Color.parseColor("#252421"),Color.parseColor("#18231f")))
  }
  fun label(value:String,size:Float,tint:String)=TextView(this).apply{
   text=value;textSize=size;setTextColor(Color.parseColor(tint));gravity=Gravity.CENTER;maxLines=2
   ellipsize=android.text.TextUtils.TruncateAt.END
  }
  fun disc(tint:String)=android.graphics.drawable.GradientDrawable().apply{
   shape=android.graphics.drawable.GradientDrawable.OVAL;setColor(Color.parseColor(tint))
   setStroke(1.dp,0x33FFFFFF)
  }
  root.addView(label("Ф Е Н И К С",13f,"#e4cbb7"))
  val center=LinearLayout(this).apply{orientation=LinearLayout.VERTICAL;gravity=Gravity.CENTER}
  root.addView(center,LinearLayout.LayoutParams(-1,0,1f))
  val initial=label(name.trim().take(1).uppercase(),44f,"#fffaf3").apply{background=disc("#998c79")}
  center.addView(initial,104.dp,104.dp)
  center.addView(label(name,32f,"#fffaf3").apply{setPadding(0,20.dp,0,10.dp)})
  center.addView(label(if(video)"Входящий видеозвонок" else "Входящий звонок",16f,"#d7d4cb"))
  val buttons=LinearLayout(this).apply{gravity=Gravity.CENTER}
  fun action(title:String,tint:String,answer:Boolean,click:()->Unit){
   val column=LinearLayout(this).apply{
    orientation=LinearLayout.VERTICAL;gravity=Gravity.CENTER
    contentDescription=title;isFocusable=true;setOnClickListener{click()}
   }
   val icon=ImageView(this).apply{
    background=disc(tint)
    setImageResource(if(video && answer) android.R.drawable.presence_video_online else android.R.drawable.sym_action_call)
    setColorFilter(Color.WHITE)
    if(!answer) rotation=135f
    setPadding(21.dp,21.dp,21.dp,21.dp)
   }
   column.addView(icon,72.dp,72.dp)
   column.addView(label(title,15f,"#fffaf3").apply{setPadding(0,12.dp,0,0)})
   buttons.addView(column,LinearLayout.LayoutParams(0,-2,1f))
  }
  action("Отклонить","#c55247",false){
   sendBroadcast(Intent(this,CallActionReceiver::class.java).setAction("decline").putExtra("callId",id))
   CallNotifications.dismiss(this,id);finish()
  }
  action("Ответить","#408362",true){CallState.open(this,id,answer=true);finish()}
  root.addView(buttons,LinearLayout.LayoutParams(-1,-2))
  setContentView(root)
  handler.removeCallbacksAndMessages(null)
  handler.post(object:Runnable{override fun run(){if(CallNotifications.pending(this@IncomingCallActivity)!=id)finish() else handler.postDelayed(this,500)}})
 }
 private val Int.dp:Int get()=(this*resources.displayMetrics.density).toInt()
 override fun onDestroy(){handler.removeCallbacksAndMessages(null);super.onDestroy()}
}
