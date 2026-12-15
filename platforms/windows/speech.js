// Windows PowerShell loads the built-in .NET Framework speech engine.
// The script is constant. Locale is passed separately through the environment.
module.exports = String.raw`
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
function Send-Transcript($kind, $text) {
  [Console]::WriteLine((@{event=$kind;text=$text} | ConvertTo-Json -Compress))
}
try {
  Add-Type -AssemblyName System.Speech
  $info = [System.Speech.Recognition.SpeechRecognitionEngine]::InstalledRecognizers() |
    Where-Object { $_.Culture.Name -eq $env:GPCODE_SPEECH_LANGUAGE } | Select-Object -First 1
  if (!$info) { Send-Transcript 'error' 'Windows konuşma paketi bulunamadı. Mesaj alanında Win + H tuşlarını kullanın.'; exit }
  $engine = [System.Speech.Recognition.SpeechRecognitionEngine]::new($info)
  $engine.LoadGrammar([System.Speech.Recognition.DictationGrammar]::new())
  $engine.SetInputToDefaultAudioDevice()
  Register-ObjectEvent -InputObject $engine -EventName SpeechRecognized -SourceIdentifier phrase | Out-Null
  Register-ObjectEvent -InputObject $engine -EventName SpeechHypothesized -SourceIdentifier guess | Out-Null
  $engine.RecognizeAsync([System.Speech.Recognition.RecognizeMode]::Multiple)
  Send-Transcript 'listening' ''
  $until = [DateTime]::UtcNow.AddSeconds(55)
  $confirmed = ''
  $latest = ''
  while ([DateTime]::UtcNow -lt $until) {
    $message = Wait-Event -Timeout 1
    if ($null -ne $message) {
      $latest = ($confirmed + ' ' + $message.SourceEventArgs.Result.Text).Trim()
      if ($message.SourceIdentifier -eq 'phrase') { $confirmed = $latest }
      Send-Transcript 'partial' $latest
      Remove-Event -EventIdentifier $message.EventIdentifier
    }
  }
  if ($latest) { Send-Transcript 'final' $latest } else { Send-Transcript 'error' 'Konuşma algılanmadı.' }
} catch {
  Send-Transcript 'error' 'Mikrofon veya Windows konuşma tanıma kullanılamıyor. Win + H ile deneyin.'
} finally {
  if ($engine) { $engine.Dispose() }
}
`;
