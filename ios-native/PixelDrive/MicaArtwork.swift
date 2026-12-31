import SwiftUI

enum MicaPattern {
    case bars, arcs, waves, blocks, diamond, pulse
}

struct MicaPalette {
    let id: String
    let primary: Color
    let secondary: Color
    let tertiary: Color
    let pattern: MicaPattern
}

let micaPalettes: [MicaPalette] = [
    MicaPalette(id: "cobalt", primary: Color(red: 0, green: 0.47, blue: 0.83), secondary: Color(red: 0.30, green: 0.76, blue: 1.0), tertiary: Color(red: 0.01, green: 0.51, blue: 0.53), pattern: .bars),
    MicaPalette(id: "iris", primary: Color(red: 0.53, green: 0.39, blue: 0.72), secondary: Color(red: 0.76, green: 0.22, blue: 0.70), tertiary: Color(red: 0.30, green: 0.76, blue: 1.0), pattern: .arcs),
    MicaPalette(id: "teal", primary: Color(red: 0.01, green: 0.51, blue: 0.53), secondary: Color(red: 0.31, green: 0.90, blue: 1.0), tertiary: Color(red: 0.06, green: 0.49, blue: 0.06), pattern: .waves),
    MicaPalette(id: "amber", primary: Color(red: 0.79, green: 0.31, blue: 0.06), secondary: Color(red: 1.0, green: 0.73, blue: 0.0), tertiary: Color(red: 0.82, green: 0.20, blue: 0.22), pattern: .blocks),
    MicaPalette(id: "sage", primary: Color(red: 0.06, green: 0.49, blue: 0.06), secondary: Color(red: 0.42, green: 0.80, blue: 0.37), tertiary: Color(red: 0.01, green: 0.51, blue: 0.53), pattern: .diamond),
    MicaPalette(id: "berry", primary: Color(red: 0.76, green: 0.22, blue: 0.70), secondary: Color(red: 1.0, green: 0.54, blue: 0.85), tertiary: Color(red: 0.53, green: 0.39, blue: 0.72), pattern: .pulse),
]

func micaPalette(for seed: String) -> MicaPalette {
    var hash: UInt32 = 2166136261
    for scalar in seed.unicodeScalars {
        hash = (hash ^ scalar.value) &* 16777619
    }
    return micaPalettes[Int(hash) % micaPalettes.count]
}

struct FlattenedMicaArtworkView: View {
    let seed: String
    let size: CGFloat

    var body: some View {
        let pal = micaPalette(for: seed)
        Canvas { ctx, sz in
            let w = sz.width
            let h = sz.height
            ctx.fill(Path(CGRect(origin: .zero, size: sz)), with: .color(pal.primary))
            switch pal.pattern {
            case .bars:
                ctx.fill(Path(roundedRect: CGRect(x: w*0.14, y: h*0.42, width: w*0.12, height: h*0.38), cornerRadius: w*0.06), with: .color(pal.secondary))
                ctx.fill(Path(roundedRect: CGRect(x: w*0.33, y: h*0.20, width: w*0.12, height: h*0.60), cornerRadius: w*0.06), with: .color(.white.opacity(0.92)))
                ctx.fill(Path(roundedRect: CGRect(x: w*0.52, y: h*0.32, width: w*0.12, height: h*0.48), cornerRadius: w*0.06), with: .color(pal.secondary.opacity(0.85)))
                ctx.fill(Path(roundedRect: CGRect(x: w*0.71, y: h*0.48, width: w*0.12, height: h*0.32), cornerRadius: w*0.06), with: .color(pal.tertiary))
            case .arcs:
                ctx.fill(Path(ellipseIn: CGRect(x: w*0.26, y: h*0.26, width: w*1.12, height: h*1.12)), with: .color(pal.secondary.opacity(0.85)))
                ctx.fill(Path(ellipseIn: CGRect(x: -w*0.04, y: -h*0.04, width: w*0.56, height: h*0.56)), with: .color(pal.tertiary.opacity(0.75)))
                ctx.fill(Path(ellipseIn: CGRect(x: w*0.36, y: h*0.36, width: w*0.28, height: h*0.28)), with: .color(.white.opacity(0.9)))
            case .waves:
                var path = Path()
                path.move(to: CGPoint(x: 0, y: h*0.65))
                path.addQuadCurve(to: CGPoint(x: w*0.5, y: h*0.65), control: CGPoint(x: w*0.25, y: h*0.45))
                path.addQuadCurve(to: CGPoint(x: w, y: h*0.65), control: CGPoint(x: w*0.75, y: h*0.85))
                path.addLine(to: CGPoint(x: w, y: h))
                path.addLine(to: CGPoint(x: 0, y: h))
                path.closeSubpath()
                ctx.fill(path, with: .color(pal.secondary.opacity(0.85)))
                ctx.fill(Path(ellipseIn: CGRect(x: w*0.17, y: h*0.17, width: w*0.26, height: h*0.26)), with: .color(.white.opacity(0.9)))
            case .blocks:
                ctx.fill(Path(roundedRect: CGRect(x: w*0.14, y: h*0.14, width: w*0.38, height: h*0.38), cornerRadius: w*0.08), with: .color(pal.secondary))
                ctx.fill(Path(roundedRect: CGRect(x: w*0.48, y: h*0.48, width: w*0.38, height: h*0.38), cornerRadius: w*0.08), with: .color(pal.tertiary))
                ctx.fill(Path(ellipseIn: CGRect(x: w*0.56, y: h*0.14, width: w*0.28, height: h*0.28)), with: .color(.white.opacity(0.9)))
            case .diamond:
                var path = Path()
                path.move(to: CGPoint(x: w*0.5, y: h*0.14))
                path.addLine(to: CGPoint(x: w*0.86, y: h*0.5))
                path.addLine(to: CGPoint(x: w*0.5, y: h*0.86))
                path.addLine(to: CGPoint(x: w*0.14, y: h*0.5))
                path.closeSubpath()
                ctx.fill(path, with: .color(pal.secondary.opacity(0.9)))
                ctx.fill(Path(ellipseIn: CGRect(x: w*0.36, y: h*0.36, width: w*0.28, height: h*0.28)), with: .color(.white.opacity(0.9)))
            case .pulse:
                ctx.fill(Path(ellipseIn: CGRect(x: w*0.12, y: h*0.12, width: w*0.76, height: h*0.76)), with: .color(pal.tertiary.opacity(0.65)))
                ctx.fill(Path(ellipseIn: CGRect(x: w*0.24, y: h*0.24, width: w*0.52, height: h*0.52)), with: .color(pal.secondary.opacity(0.88)))
                ctx.fill(Path(roundedRect: CGRect(x: w*0.43, y: h*0.34, width: w*0.14, height: h*0.32), cornerRadius: w*0.07), with: .color(.white.opacity(0.95)))
            }
        }
        .frame(width: size, height: size)
        .clipShape(RoundedRectangle(cornerRadius: 10))
        .drawingGroup() // Metal hardware-accelerated rendering
    }
}
