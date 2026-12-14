import Foundation
import Speech
import AVFoundation

// One recognition session per process. No audio is written to disk.
let engine = AVAudioEngine()
let request = SFSpeechAudioBufferRecognitionRequest()
var recognizer: SFSpeechRecognizer?
var task: SFSpeechRecognitionTask?
var latest = ""
var recording = false
var finishing = false
let locale = CommandLine.arguments[1]
let localOnly = CommandLine.arguments[2] == "local"

func emit(_ event: String, _ text: String = "") {
    if var data = try? JSONSerialization.data(withJSONObject: ["event": event, "text": text]) {
        data.append(10)
        FileHandle.standardOutput.write(data)
    }
}
func fail(_ reason: String) -> Never {
    emit("error", reason)
    exit(1)
}
func stopAudio() {
    if recording {
        recording = false
        engine.stop()
        engine.inputNode.removeTap(onBus: 0)
        request.endAudio()
    }
}
func finish() -> Never {
    stopAudio()
    if latest.isEmpty { fail("Konuşma algılanmadı.") }
    emit("final", latest)
    exit(0)
}
func stop() {
    if finishing { return }
    finishing = true
    if !recording { exit(0) }
    stopAudio()
    DispatchQueue.main.asyncAfter(deadline: .now() + 3) { finish() }
}
func startRecording() {
    guard let service = SFSpeechRecognizer(locale: Locale(identifier: locale)), service.isAvailable else {
        fail("Seçili dil için Apple konuşma tanıma kullanılamıyor.")
    }
    recognizer = service
    if localOnly && !service.supportsOnDeviceRecognition {
        fail("Bu dilde çevrimdışı tanıma yok. Dikte dil paketini yükleyin veya Apple’a ses gönderimine izin verin.")
    }
    request.requiresOnDeviceRecognition = localOnly
    request.shouldReportPartialResults = true
    let node = engine.inputNode
    let format = node.outputFormat(forBus: 0)
    if format.sampleRate == 0 || format.channelCount == 0 { fail("Mikrofon bulunamadı.") }
    task = service.recognitionTask(with: request) { result, error in
        DispatchQueue.main.async {
            if let result = result {
                latest = result.bestTranscription.formattedString
                if result.isFinal { finish() }
                emit("partial", latest)
            }
            if error != nil {
                if !latest.isEmpty { finish() }
                fail("Tanıma başarısız. Mikrofonu ve dikte dil paketini kontrol edin.")
            }
        }
    }
    node.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
        request.append(buffer)
    }
    engine.prepare()
    do { try engine.start() } catch { fail("Mikrofon başlatılamadı.") }
    recording = true
    emit("listening")
    DispatchQueue.main.asyncAfter(deadline: .now() + 55) { stop() }
}
DispatchQueue.global().async {
    let line = readLine()
    DispatchQueue.main.async {
        if line == "stop" { stop() } else { exit(0) }
    }
}
SFSpeechRecognizer.requestAuthorization { status in
    guard status == .authorized else { fail("Gizlilik ve Güvenlik ayarlarında Konuşma Tanıma izni verin.") }
    AVCaptureDevice.requestAccess(for: .audio) { allowed in
        guard allowed else { fail("Gizlilik ve Güvenlik ayarlarında Mikrofon izni verin.") }
        DispatchQueue.main.async { startRecording() }
    }
}
RunLoop.main.run()
