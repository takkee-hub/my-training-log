package jp.takkeelab.healthlog.preview

import android.os.Bundle
import android.widget.TextView
import androidx.activity.result.ActivityResultLauncher
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.time.TimeRangeFilter
import androidx.lifecycle.lifecycleScope
import com.getcapacitor.BridgeActivity
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

private val stepPermission = HealthPermission.getReadPermission(StepsRecord::class)

class MainActivity : BridgeActivity() {
    private lateinit var permissionLauncher: ActivityResultLauncher<Set<String>>
    private var pending: PluginCall? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(DailySteps::class.java)
        super.onCreate(savedInstanceState)
        permissionLauncher = registerForActivityResult(
            PermissionController.createRequestPermissionResultContract()
        ) { granted ->
            val call = pending ?: return@registerForActivityResult
            pending = null
            if (stepPermission in granted) readToday(call, false)
            else reply(call, "permission")
        }
    }

    fun readToday(call: PluginCall, requestAccess: Boolean) {
        lifecycleScope.launch {
            try {
                if (HealthConnectClient.getSdkStatus(this@MainActivity) != HealthConnectClient.SDK_AVAILABLE) {
                    reply(call, "unavailable")
                    return@launch
                }
                val client = HealthConnectClient.getOrCreate(this@MainActivity)
                if (stepPermission !in client.permissionController.getGrantedPermissions()) {
                    if (!requestAccess || pending != null) {
                        reply(call, "permission")
                    } else {
                        pending = call
                        try {
                            permissionLauncher.launch(setOf(stepPermission))
                        } catch (error: Exception) {
                            pending = null
                            throw error
                        }
                    }
                    return@launch
                }
                val now = Instant.now()
                val zone = ZoneId.systemDefault()
                val start = LocalDate.ofInstant(now, zone).atStartOfDay(zone).toInstant()
                val result = client.aggregate(
                    AggregateRequest(
                        metrics = setOf(StepsRecord.COUNT_TOTAL),
                        timeRangeFilter = TimeRangeFilter.between(start, now)
                    )
                )
                val steps = result[StepsRecord.COUNT_TOTAL]
                if (steps == null) reply(call, "noData")
                else call.resolve(JSObject().put("status", "ok").put("steps", steps))
            } catch (error: CancellationException) {
                throw error
            } catch (error: Exception) {
                reply(call, "error")
            }
        }
    }

    private fun reply(call: PluginCall, status: String) {
        call.resolve(JSObject().put("status", status))
    }
}

@CapacitorPlugin(name = "DailySteps")
class DailySteps : Plugin() {
    @PluginMethod
    fun readToday(call: PluginCall) {
        (activity as MainActivity).readToday(call, call.getBoolean("requestAccess") == true)
    }
}

class StepsPermissionRationale : android.app.Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(TextView(this).apply {
            val margin = (24 * resources.displayMetrics.density).toInt()
            setPadding(margin, margin, margin, margin)
            textSize = 18f
            text = "当日分を表示するため、ヘルスコネクトの歩数だけを読み取ります。歩数は外部に送信されません。アクセスはヘルスコネクトのアプリ権限から取り消せます。"
        })
    }
}
