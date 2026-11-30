import HealthKit
import SwiftUI

@main
struct StepsApp: App {
    var body: some Scene {
        WindowGroup { StepsView() }
    }
}

struct StepsView: View {
    @Environment(\.scenePhase) private var scenePhase
    @AppStorage("stepsConnectionRequested") private var connectionRequested = false
    @State private var store = HKHealthStore()
    @State private var steps: Int?
    @State private var updatedAt: Date?
    @State private var message = "連携すると、ヘルスケアから歩数を読み取ります。"
    @State private var busy = false

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Text(steps.map { "\($0.formatted()) 歩" } ?? "—")
                        .font(.largeTitle.bold())
                        .monospacedDigit()
                    if let updatedAt {
                        Text("取得時刻 \(updatedAt.formatted(date: .omitted, time: .shortened))")
                            .foregroundStyle(.secondary)
                    }
                    Text(message)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                    Button(connectionRequested ? "歩数を更新" : "ヘルスケアと連携") {
                        Task { await refresh(requestAccess: !connectionRequested) }
                    }
                    .disabled(busy)
                } header: {
                    Text("今日の歩数")
                } footer: {
                    Text("歩数の読み取りのみを使用します。取得した歩数を外部へ送信しません。")
                }
            }
            .navigationTitle("Health & Training Log")
        }
        .task(id: scenePhase) {
            if scenePhase == .active && connectionRequested {
                await refresh()
            }
        }
    }

    @MainActor
    private func refresh(requestAccess: Bool = false) async {
        guard !busy else { return }
        guard HKHealthStore.isHealthDataAvailable() else {
            message = "この端末ではヘルスケア連携を利用できません。"
            return
        }
        busy = true
        defer { busy = false }
        steps = nil
        updatedAt = nil

        do {
            let stepType = HKQuantityType(.stepCount)
            if requestAccess {
                try await store.requestAuthorization(toShare: [], read: [stepType])
                connectionRequested = true
            }

            let now = Date()
            let start = Calendar.current.startOfDay(for: now)
            let interval = HKQuery.predicateForSamples(withStart: start, end: now)
            let predicate = HKSamplePredicate.quantitySample(type: stepType, predicate: interval)
            let query = HKStatisticsQueryDescriptor(predicate: predicate, options: .cumulativeSum)
            let result = try await query.result(for: store)
            guard !Task.isCancelled else { return }
            let quantity = result?.sumQuantity()
            steps = quantity.map { Int($0.doubleValue(for: .count()).rounded()) }
            updatedAt = Date()
            message = steps == nil
                ? "歩数を取得できませんでした。歩数の記録と、ヘルスケアでこのアプリの読み取り許可をご確認ください。"
                : "ヘルスケアから取得しました。"
        } catch {
            guard !Task.isCancelled else { return }
            message = "歩数を取得できませんでした。端末のロックを解除し、少し待ってから再度お試しください。"
        }
    }
}
