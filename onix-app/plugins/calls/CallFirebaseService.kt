package onix.ru.calls

import com.google.firebase.messaging.RemoteMessage
import expo.modules.notifications.service.ExpoFirebaseMessagingService

class CallFirebaseService:ExpoFirebaseMessagingService(){
 override fun onMessageReceived(message:RemoteMessage){
  if(message.data["type"] in listOf("call.incoming","call.dismiss"))CallState.receive(this,message.data)
  else super.onMessageReceived(message)
 }
}
