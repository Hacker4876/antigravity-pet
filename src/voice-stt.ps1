[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ErrorActionPreference = "Stop"

try {
    Add-Type -AssemblyName System.Speech
    $installed = [System.Speech.Recognition.SpeechRecognitionEngine]::InstalledRecognizers()
    if (-not $installed -or $installed.Count -eq 0) {
        @{
            ok = $false
            unavailable = $true
            error = "В Windows не установлен голосовой пакет System.Speech. Используйте Win+H в поле ввода."
        } | ConvertTo-Json -Compress
        exit 0
    }

    $chosen = $installed | Where-Object { $_.Culture.Name -like "ru*" } | Select-Object -First 1
    if (-not $chosen) {
        $chosen = $installed | Where-Object { $_.Culture.Name -like "en*" } | Select-Object -First 1
    }
    if (-not $chosen) {
        $chosen = $installed | Select-Object -First 1
    }

    $recognizer = New-Object System.Speech.Recognition.SpeechRecognitionEngine($chosen.Culture)
    $recognizer.LoadGrammar((New-Object System.Speech.Recognition.DictationGrammar))
    $recognizer.SetInputToDefaultAudioDevice()
    $result = $recognizer.Recognize([TimeSpan]::FromSeconds(8))
    $recognizer.Dispose()

    if ($result -and $result.Text) {
        @{
            ok = $true
            text = $result.Text
            culture = $chosen.Culture.Name
        } | ConvertTo-Json -Compress
    } else {
        @{
            ok = $false
            unavailable = $false
            error = "Речь не распознана."
        } | ConvertTo-Json -Compress
    }
} catch {
    @{
        ok = $false
        unavailable = $true
        error = $_.Exception.Message
    } | ConvertTo-Json -Compress
}
