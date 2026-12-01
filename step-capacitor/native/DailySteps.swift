import Capacitor
import HealthKit

@objc(DailySteps)
final class DailySteps: CAPPlugin, CAPBridgedPlugin {
    let identifier = "DailySteps"
    let jsName = "DailySteps"
    let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "readToday", returnType: CAPPluginReturnPromise)!]
    private let store = HKHealthStore()

    @objc func readToday(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else {
            call.resolve(["status": "unavailable"])
            return
        }

        let type = HKQuantityType(.stepCount)
        Task { @MainActor in
            do {
                if call.getBool("requestAccess") == true {
                    try await store.requestAuthorization(toShare: [], read: [type])
                }
                let now = Date()
                let range = HKQuery.predicateForSamples(
                    withStart: Calendar.current.startOfDay(for: now), end: now
                )
                let predicate = HKSamplePredicate.quantitySample(type: type, predicate: range)
                let query = HKStatisticsQueryDescriptor(predicate: predicate, options: .cumulativeSum)
                if let quantity = try await query.result(for: store)?.sumQuantity() {
                    call.resolve(["status": "ok", "steps": Int(quantity.doubleValue(for: .count()).rounded())])
                } else {
                    call.resolve(["status": "noData"])
                }
            } catch {
                call.resolve(["status": "error"])
            }
        }
    }
}

final class StepsViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(DailySteps())
    }
}
