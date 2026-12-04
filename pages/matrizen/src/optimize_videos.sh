#!/bin/bash

# Ordner mit den Videos
TARGET_DIR="neu"

# Prüfen, ob das Verzeichnis existiert
if [ ! -d "$TARGET_DIR" ]; then
    echo "Fehler: Das Verzeichnis '$TARGET_DIR' existiert nicht."
    exit 1
fi

# Prüfen, ob ffmpeg installiert ist
if ! command -v ffmpeg &> /dev/null; then
    echo "Fehler: 'ffmpeg' wurde nicht gefunden. Bitte installiere es zuerst."
    exit 1
fi

# Verarbeite alle gängigen Videoformate im Ordner
find "$TARGET_DIR" -type f \( -name "*.mp4" -o -name "*.mkv" -o -name "*.mov" -o -name "*.avi" \) | while read -r video; do
    echo "========================================"
    echo "Verarbeite Datei: $video"
    echo "========================================"

    # Temporären Dateinamen für die Bearbeitung erstellen
    temp_output="${video%.*}_tmp.mp4"

    # FFmpeg-Aufruf für maximale Kompatibilität, Schärfe und Kompression
    ffmpeg -y -i "$video" \
        -c:v libx264 -preset slow -crf 22 \
        -profile:v high -level:v 4.2 -pix_fmt yuv420p \
        -movflags +faststart \
        -c:a aac -b:a 128k \
        "$temp_output"

    # Prüfen, ob die Konvertierung erfolgreich war
    if [ $? -eq 0 ]; then
        # Altes Original löschen
        rm "$video"

        # Ziel-Dateiname definieren (wir nutzen .mp4, da es das beste Containerformat für Chrome ist)
        final_output="${video%.*}.mp4"

        # Temporäre Datei an den endgültigen Platz verschieben
        mv "$temp_output" "$final_output"
        echo "Erfolgreich optimiert und ersetzt: $final_output"
    else
        echo "Fehler bei der Verarbeitung von $video. Original wird nicht gelöscht."
        rm -f "$temp_output"
    fi
done

echo "========================================"
echo "Alle Videos im Ordner '$TARGET_DIR' wurden verarbeitet!"
echo "========================================"
