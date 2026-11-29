import SwiftUI
import WidgetKit

/// Lock-screen button: opens the app straight into voice logging.
struct VoiceEntry: TimelineEntry { let date: Date }

struct VoiceProvider: TimelineProvider {
  func placeholder(in context: Context) -> VoiceEntry { VoiceEntry(date: .now) }
  func getSnapshot(in context: Context, completion: @escaping (VoiceEntry) -> Void) { completion(VoiceEntry(date: .now)) }
  func getTimeline(in context: Context, completion: @escaping (Timeline<VoiceEntry>) -> Void) {
    completion(Timeline(entries: [VoiceEntry(date: .now)], policy: .never))
  }
}

struct VoiceWidgetView: View {
  var entry: VoiceEntry
  var body: some View {
    ZStack {
      AccessoryWidgetBackground()
      Image(systemName: "mic.fill").font(.title2)
    }
    .widgetURL(URL(string: "finance-tracker:///Log?voice=1"))
    .accessibilityLabel("Log a spend by voice")
    .containerBackgroundIfAvailable()
  }
}

private extension View {
  @ViewBuilder func containerBackgroundIfAvailable() -> some View {
    if #available(iOS 17.0, *) { containerBackground(.clear, for: .widget) } else { self }
  }
}

@main
struct VoiceWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "VoiceWidget", provider: VoiceProvider()) { entry in
      VoiceWidgetView(entry: entry)
    }
    .configurationDisplayName("Log by voice")
    .description("Tap to say what you spent.")
    .supportedFamilies([.accessoryCircular])
  }
}
