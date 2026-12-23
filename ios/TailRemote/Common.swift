import SwiftUI

/// A text of Localizable.xcstrings in the language of the app, with `values` put in.
func text(_ key: String, _ values: any CVarArg...) -> String {
    let format = Bundle.main.localizedString(forKey: key, value: nil, table: nil)
    return values.isEmpty ? format : String(format: format, arguments: values)
}

extension ShapeStyle where Self == Color {
    static var surface: Color { Color(rgb: 0x141417) }
    static var outline: Color { Color(rgb: 0x3F3F46) }
    static var ink: Color { Color(rgb: 0xF4F4F5) }
    static var faint: Color { Color(rgb: 0xA1A1AA) }
    static var fainter: Color { Color(rgb: 0x71717A) }
    static var accent: Color { Color(rgb: 0x3B82F6) }
    static var online: Color { Color(rgb: 0x22C55E) }
}

extension Color {
    static let background = Color(rgb: 0x09090B)

    init(rgb: Int) {
        self.init(red: Double(rgb >> 16 & 0xFF) / 255, green: Double(rgb >> 8 & 0xFF) / 255, blue: Double(rgb & 0xFF) / 255)
    }
}

extension View {
    /// The box around a row or a text field.
    func box() -> some View {
        background(.surface, in: .rect(cornerRadius: 12))
            .overlay { RoundedRectangle(cornerRadius: 12).strokeBorder(.outline) }
    }

    /// A short message at the bottom of the screen that goes away by itself.
    func toast(_ message: Binding<String?>) -> some View {
        overlay(alignment: .bottom) {
            if let text = message.wrappedValue {
                Text(text)
                    .font(.footnote)
                    .foregroundStyle(.ink)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 16)
                    .padding(.vertical, 10)
                    .background(Color(rgb: 0x27272A), in: .rect(cornerRadius: 20))
                    .padding(24)
                    .allowsHitTesting(false)
                    .transition(.opacity)
                    .task(id: text) {
                        AccessibilityNotification.Announcement(text).post()
                        try? await Task.sleep(for: .seconds(3))
                        if !Task.isCancelled { message.wrappedValue = nil }
                    }
            }
        }
        .animation(.default, value: message.wrappedValue)
    }
}
