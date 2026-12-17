package expo.modules.playupdate

import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.install.model.UpdateAvailability
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// check() -> { available, versionCode, staleDays } from Google Play. It never
// fails: off Play (or offline) it answers { available: false, error }.
class PlayUpdateModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PlayUpdate")

    AsyncFunction("check") { promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.resolve(mapOf("available" to false, "error" to "no context"))
        return@AsyncFunction
      }
      try {
        AppUpdateManagerFactory.create(context).appUpdateInfo
          .addOnSuccessListener { info ->
            promise.resolve(
              mapOf(
                "available" to (info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE),
                "versionCode" to info.availableVersionCode(),
                "staleDays" to (info.clientVersionStalenessDays() ?: -1)
              )
            )
          }
          .addOnFailureListener { e ->
            promise.resolve(mapOf("available" to false, "error" to (e.message ?: "failed")))
          }
      } catch (e: Exception) {
        promise.resolve(mapOf("available" to false, "error" to (e.message ?: "failed")))
      }
    }
  }
}
