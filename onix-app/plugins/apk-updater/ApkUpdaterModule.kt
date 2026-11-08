package onix.ru.apkupdater

import android.app.DownloadManager
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.Settings
import androidx.core.content.FileProvider
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File
import java.security.MessageDigest

/**
 * Downloads a release APK and hands it to Android's package installer.
 *
 * DownloadManager keeps the transfer alive in the background, while the JS
 * layer polls getDownloadStatus() to render progress. The file is stored in
 * the app's external files directory, so no storage permission is needed.
 */
class ApkUpdaterModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  private val prefs = reactContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  override fun getName(): String = "ApkUpdater"

  @ReactMethod
  fun getVersionInfo(promise: Promise) {
    try {
      val info = reactContext.packageManager.getPackageInfo(reactContext.packageName, 0)
      @Suppress("DEPRECATION")
      val code = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        info.longVersionCode
      } else {
        info.versionCode.toLong()
      }
      promise.resolve(
        Arguments.createMap().apply {
          putInt("versionCode", code.toInt())
          putString("versionName", info.versionName ?: "")
        },
      )
    } catch (e: Exception) {
      promise.reject("version_info_failed", e.message, e)
    }
  }

  @ReactMethod
  fun download(url: String, fileName: String, expectedSha256: String?, promise: Promise) {
    try {
      val uri = Uri.parse(url)
      if (uri.scheme != "https" && uri.scheme != "http") {
        promise.reject("bad_url", "Ссылка на обновление должна начинаться с http или https")
        return
      }

      val safeName = sanitizeFileName(fileName)
      val externalDir = reactContext.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
      val target = if (externalDir != null) {
        File(externalDir, safeName)
      } else {
        File(reactContext.filesDir, "updates/$safeName").also { it.parentFile?.mkdirs() }
      }
      target.parentFile?.mkdirs()
      if (target.exists()) target.delete()

      val request = DownloadManager.Request(uri)
        .setTitle("Обновление Феникс")
        .setDescription("Скачиваем новую версию приложения")
        .setMimeType(APK_MIME)
        .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
        .setAllowedOverMetered(true)
        .setAllowedOverRoaming(false)

      if (externalDir != null) {
        request.setDestinationInExternalFilesDir(reactContext, Environment.DIRECTORY_DOWNLOADS, safeName)
      } else {
        request.setDestinationUri(Uri.fromFile(target))
      }

      val manager = reactContext.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
      val id = manager.enqueue(request)

      prefs.edit()
        .putLong(KEY_DOWNLOAD_ID, id)
        .putString(KEY_FILE_NAME, safeName)
        .putString(KEY_SHA256, expectedSha256.orEmpty())
        .putBoolean(KEY_VERIFIED, false)
        .apply()

      promise.resolve(id.toDouble())
    } catch (e: Exception) {
      promise.reject("download_failed", e.message, e)
    }
  }

  @ReactMethod
  fun getDownloadStatus(promise: Promise) {
    val id = prefs.getLong(KEY_DOWNLOAD_ID, -1L)
    if (id < 0) {
      promise.resolve(statusMap("idle", 0, 0))
      return
    }

    try {
      val manager = reactContext.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
      manager.query(DownloadManager.Query().setFilterById(id)).use { cursor ->
        if (!cursor.moveToFirst()) {
          resetDownload()
          promise.resolve(statusMap("failed", 0, 0, "download_missing"))
          return
        }

        val status = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))
        val downloaded = cursor.getLong(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR))
        val total = cursor.getLong(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES))

        when (status) {
          DownloadManager.STATUS_SUCCESSFUL -> {
            val file = storedFile()
            if (file == null || !file.exists()) {
              resetDownload()
              promise.resolve(statusMap("failed", downloaded, total, "file_missing"))
              return
            }
            if (!verify(file)) {
              resetDownload()
              promise.resolve(statusMap("failed", downloaded, total, "checksum_mismatch"))
              return
            }
            val size = if (total > 0) total else file.length()
            promise.resolve(statusMap("successful", size, size))
          }

          DownloadManager.STATUS_FAILED -> {
            val reason = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON))
            resetDownload()
            promise.resolve(statusMap("failed", downloaded, total, reason.toString()))
          }

          else -> promise.resolve(statusMap("running", downloaded, total))
        }
      }
    } catch (e: Exception) {
      promise.reject("download_status_failed", e.message, e)
    }
  }

  @ReactMethod
  fun install(promise: Promise) {
    val id = prefs.getLong(KEY_DOWNLOAD_ID, -1L)
    if (id < 0) {
      promise.reject("no_download", "Сначала скачайте обновление")
      return
    }

    try {
      val manager = reactContext.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
      val status = manager.query(DownloadManager.Query().setFilterById(id)).use { cursor ->
        if (!cursor.moveToFirst()) {
          -1
        } else {
          cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))
        }
      }
      if (status != DownloadManager.STATUS_SUCCESSFUL) {
        promise.reject("not_ready", "Обновление ещё не скачано")
        return
      }

      val file = storedFile()
      if (file == null || !file.exists()) {
        promise.reject("file_missing", "Файл обновления не найден")
        return
      }
      if (!verify(file)) {
        promise.reject("checksum_mismatch", "Файл обновления повреждён. Скачайте его ещё раз.")
        return
      }

      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
        !reactContext.packageManager.canRequestPackageInstalls()
      ) {
        openUnknownSourcesSettings()
        promise.reject(
          "install_permission",
          "Разрешите установку приложений из этого источника и нажмите «Установить» ещё раз.",
        )
        return
      }

      val uri = FileProvider.getUriForFile(
        reactContext,
        "${reactContext.packageName}.fileprovider",
        file,
      )
      val intent = Intent(Intent.ACTION_VIEW).apply {
        setDataAndType(uri, APK_MIME)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        clipData = ClipData.newRawUri("onix-update", uri)
      }
      reactContext.startActivity(intent)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("install_failed", e.message, e)
    }
  }

  @ReactMethod
  fun canInstall(promise: Promise) {
    val allowed = Build.VERSION.SDK_INT < Build.VERSION_CODES.O ||
      reactContext.packageManager.canRequestPackageInstalls()
    promise.resolve(allowed)
  }

  @ReactMethod
  fun openInstallSettings(promise: Promise) {
    try {
      openUnknownSourcesSettings()
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("settings_failed", e.message, e)
    }
  }

  private fun openUnknownSourcesSettings() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val intent = Intent(
      Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
      Uri.parse("package:${reactContext.packageName}"),
    )
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    reactContext.startActivity(intent)
  }

  private fun storedFile(): File? {
    val name = prefs.getString(KEY_FILE_NAME, null) ?: return null
    if (name.isBlank()) return null
    val externalDir = reactContext.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
    return if (externalDir != null) File(externalDir, name) else File(reactContext.filesDir, "updates/$name")
  }

  /** Verifies SHA-256 once per download; the result is cached in preferences. */
  private fun verify(file: File): Boolean {
    if (prefs.getBoolean(KEY_VERIFIED, false)) return true

    val expected = prefs.getString(KEY_SHA256, "").orEmpty().trim().lowercase()
    if (expected.isNotEmpty()) {
      val actual = sha256(file)
      if (actual != expected) {
        file.delete()
        return false
      }
    }

    prefs.edit().putBoolean(KEY_VERIFIED, true).apply()
    return true
  }

  private fun sha256(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    file.inputStream().use { input ->
      val buffer = ByteArray(1024 * 1024)
      while (true) {
        val read = input.read(buffer)
        if (read <= 0) break
        digest.update(buffer, 0, read)
      }
    }
    return digest.digest().joinToString("") { "%02x".format(it.toInt() and 0xff) }
  }

  private fun sanitizeFileName(input: String): String {
    val cleaned = input.replace(Regex("[^A-Za-z0-9._-]"), "_").trim('.', '_')
    return if (cleaned.isBlank() || !cleaned.endsWith(".apk", ignoreCase = true)) {
      "onix-update.apk"
    } else {
      cleaned
    }
  }

  private fun statusMap(status: String, downloaded: Long, total: Long, reason: String? = null) =
    Arguments.createMap().apply {
      putString("status", status)
      putDouble("downloaded", downloaded.toDouble())
      putDouble("total", total.toDouble())
      if (reason != null) putString("reason", reason)
    }

  private fun resetDownload() {
    prefs.edit()
      .remove(KEY_DOWNLOAD_ID)
      .remove(KEY_FILE_NAME)
      .remove(KEY_SHA256)
      .remove(KEY_VERIFIED)
      .apply()
  }

  companion object {
    private const val PREFS = "onix_apk_updater"
    private const val KEY_DOWNLOAD_ID = "download_id"
    private const val KEY_FILE_NAME = "file_name"
    private const val KEY_SHA256 = "sha256"
    private const val KEY_VERIFIED = "verified"
    private const val APK_MIME = "application/vnd.android.package-archive"
  }
}
