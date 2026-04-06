import { Component, signal } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import {
  HttpClient,
  HttpErrorResponse,
  HttpEvent,
  HttpEventType,
  HttpResponse,
} from "@angular/common/http";

type OutputFormat = "mp4" | "webm" | "mkv" | "mov" | "avi" | "flv" | "3gp" | "ogv";
type Mode = "crf" | "bitrate" | "targetMb";
type Lang = "en" | "it" | "fr" | "es" | "pt";

@Component({
  selector: "app-video-converter",
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: "./video-converter.html",
  styleUrl: "./video-converter.css",
})
export class VideoConverter {
  constructor(private readonly http: HttpClient) {}

  protected readonly file = signal<File | null>(null);
  protected readonly dragOver = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly shareUrl = signal<string | null>(null);
  protected readonly uploadPercent = signal(0);
  protected readonly downloadPercent = signal(0);
  protected readonly phase = signal<"idle" | "uploading" | "processing" | "downloading">(
    "idle"
  );
  protected readonly lang = signal<Lang>("en");

  protected outputFormat: OutputFormat = "mp4";
  protected mode: Mode = "crf";
  protected crf = 28;
  protected bitrateKbps = 2500;
  protected targetMb = 25;

  private readonly translations: Record<Lang, Record<string, string>> = {
    en: {
      title: "Video Toolkit",
      subtitle:
        "Upload a video, pick a format, then shrink it with quality, a bitrate cap, or a target file size.",
      dropOr: "Drop a video here or",
      browse: "browse",
      output: "Output",
      container: "Container / codec",
      sizeControl: "Size control",
      qualityCfr: "Quality (CRF)",
      maxBitrate: "Max video bitrate",
      targetSizeApprox: "Target file size (approx.)",
      crfHelp: "Higher CRF gives a smaller file, lower CRF keeps more quality.",
      bitrateHelp: "Caps video bitrate in kbps. Lower value usually means smaller size.",
      targetHelp:
        "The app estimates bitrate from duration to reach your target size. Final size can vary.",
      crfLabel: "CRF",
      crfExplain: "higher = smaller file, lower = better quality",
      bitrateLabel: "Video bitrate (kbps)",
      targetLabel: "Target size (MB, whole file)",
      targetHint:
        "Uses duration to estimate bitrate; result is usually close but not exact.",
      converting: "Converting...",
      convertDownload: "Convert & download",
      convertShare: "Convert & create share link",
      shareLinkReady: "Share link ready",
      copyLink: "Copy link",
      copied: "Copied!",
      chooseVideo: "Choose a video file first.",
      emptyResponse: "Empty response.",
      conversionFailed: "Conversion failed.",
      networkError: "Network error or server unavailable. Is the API running on port 3000?",
      progressUpload: "Upload",
      progressDownload: "Download",
      progressProcessing: "Processing on server...",
      language: "Language",
    },
    it: {
      title: "Toolkit Video",
      subtitle:
        "Carica un video, scegli il formato e riduci la dimensione con qualita, bitrate o dimensione target.",
      dropOr: "Trascina un video qui oppure",
      browse: "sfoglia",
      output: "Output",
      container: "Contenitore / codec",
      sizeControl: "Controllo dimensione",
      qualityCfr: "Qualita (CRF)",
      maxBitrate: "Bitrate video massimo",
      targetSizeApprox: "Dimensione file target (circa)",
      crfHelp: "CRF piu alto riduce la dimensione, piu basso mantiene piu qualita.",
      bitrateHelp: "Limita il bitrate video in kbps. Valore piu basso = file piu piccolo.",
      targetHelp:
        "L'app stima il bitrate in base alla durata per avvicinarsi alla dimensione scelta.",
      crfLabel: "CRF",
      crfExplain: "piu alto = file piu piccolo, piu basso = qualita migliore",
      bitrateLabel: "Bitrate video (kbps)",
      targetLabel: "Dimensione target (MB, file intero)",
      targetHint:
        "Usa la durata per stimare il bitrate; il risultato e di solito vicino ma non esatto.",
      converting: "Conversione...",
      convertDownload: "Converti e scarica",
      chooseVideo: "Seleziona prima un file video.",
      emptyResponse: "Risposta vuota.",
      conversionFailed: "Conversione non riuscita.",
      networkError: "Errore di rete o server non disponibile. API su porta 3000?",
      progressUpload: "Caricamento",
      progressDownload: "Download",
      progressProcessing: "Elaborazione sul server...",
      language: "Lingua",
    },
    fr: {
      title: "Boite Video",
      subtitle:
        "Importez une video, choisissez un format, puis reduisez la taille avec qualite, debit ou taille cible.",
      dropOr: "Deposez une video ici ou",
      browse: "parcourir",
      output: "Sortie",
      container: "Conteneur / codec",
      sizeControl: "Controle de taille",
      qualityCfr: "Qualite (CRF)",
      maxBitrate: "Debit video max",
      targetSizeApprox: "Taille cible du fichier (approx.)",
      crfHelp: "CRF plus eleve = fichier plus petit, plus bas = meilleure qualite.",
      bitrateHelp: "Limite le debit video en kbps. Plus bas donne en general un fichier plus petit.",
      targetHelp:
        "L'app estime le debit selon la duree pour approcher la taille demandee.",
      crfLabel: "CRF",
      crfExplain: "plus eleve = plus petit, plus bas = meilleure qualite",
      bitrateLabel: "Debit video (kbps)",
      targetLabel: "Taille cible (MB, fichier complet)",
      targetHint:
        "Utilise la duree pour estimer le debit; le resultat est proche mais non exact.",
      converting: "Conversion...",
      convertDownload: "Convertir et telecharger",
      chooseVideo: "Choisissez d'abord un fichier video.",
      emptyResponse: "Reponse vide.",
      conversionFailed: "Echec de la conversion.",
      networkError: "Erreur reseau ou serveur indisponible. API sur le port 3000 ?",
      progressUpload: "Envoi",
      progressDownload: "Telechargement",
      progressProcessing: "Traitement sur le serveur...",
      language: "Langue",
    },
    es: {
      title: "Herramienta de Video",
      subtitle:
        "Sube un video, elige formato y reduce tamano con calidad, bitrate o tamano objetivo.",
      dropOr: "Suelta un video aqui o",
      browse: "examinar",
      output: "Salida",
      container: "Contenedor / codec",
      sizeControl: "Control de tamano",
      qualityCfr: "Calidad (CRF)",
      maxBitrate: "Bitrate maximo de video",
      targetSizeApprox: "Tamano objetivo del archivo (aprox.)",
      crfHelp: "Un CRF mas alto da archivo mas pequeno, mas bajo mantiene mejor calidad.",
      bitrateHelp: "Limita el bitrate de video en kbps. Mas bajo suele ser menor tamano.",
      targetHelp:
        "La app estima bitrate por duracion para acercarse al tamano objetivo.",
      crfLabel: "CRF",
      crfExplain: "mas alto = mas pequeno, mas bajo = mejor calidad",
      bitrateLabel: "Bitrate de video (kbps)",
      targetLabel: "Tamano objetivo (MB, archivo completo)",
      targetHint:
        "Usa la duracion para estimar bitrate; el resultado suele ser cercano pero no exacto.",
      converting: "Convirtiendo...",
      convertDownload: "Convertir y descargar",
      chooseVideo: "Primero elige un archivo de video.",
      emptyResponse: "Respuesta vacia.",
      conversionFailed: "Conversion fallida.",
      networkError: "Error de red o servidor no disponible. API en puerto 3000?",
      progressUpload: "Subida",
      progressDownload: "Descarga",
      progressProcessing: "Procesando en servidor...",
      language: "Idioma",
    },
    pt: {
      title: "Ferramenta de Video",
      subtitle:
        "Envie um video, escolha o formato e reduza o tamanho com qualidade, bitrate ou tamanho alvo.",
      dropOr: "Solte um video aqui ou",
      browse: "procurar",
      output: "Saida",
      container: "Container / codec",
      sizeControl: "Controle de tamanho",
      qualityCfr: "Qualidade (CRF)",
      maxBitrate: "Bitrate maximo de video",
      targetSizeApprox: "Tamanho alvo do arquivo (aprox.)",
      crfHelp: "CRF maior gera arquivo menor, menor preserva mais qualidade.",
      bitrateHelp: "Limita o bitrate de video em kbps. Valor menor tende a reduzir tamanho.",
      targetHelp:
        "O app estima bitrate pela duracao para chegar perto do tamanho desejado.",
      crfLabel: "CRF",
      crfExplain: "maior = menor arquivo, menor = melhor qualidade",
      bitrateLabel: "Bitrate de video (kbps)",
      targetLabel: "Tamanho alvo (MB, arquivo completo)",
      targetHint:
        "Usa duracao para estimar bitrate; resultado costuma ser proximo, mas nao exato.",
      converting: "Convertendo...",
      convertDownload: "Converter e baixar",
      chooseVideo: "Escolha um arquivo de video primeiro.",
      emptyResponse: "Resposta vazia.",
      conversionFailed: "Falha na conversao.",
      networkError: "Erro de rede ou servidor indisponivel. API na porta 3000?",
      progressUpload: "Upload",
      progressDownload: "Download",
      progressProcessing: "Processando no servidor...",
      language: "Idioma",
    },
  };

  protected setLanguage(l: Lang) {
    this.lang.set(l);
  }

  protected t(key: string): string {
    return this.translations[this.lang()][key] ?? this.translations.en[key] ?? key;
  }

  protected onFileSelected(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    this.file.set(f ?? null);
    this.error.set(null);
  }

  protected onDrop(ev: DragEvent) {
    ev.preventDefault();
    this.dragOver.set(false);
    const f = ev.dataTransfer?.files?.[0];
    if (f?.type.startsWith("video/")) {
      this.file.set(f);
      this.error.set(null);
    }
  }

  protected onDragOver(ev: DragEvent) {
    ev.preventDefault();
    this.dragOver.set(true);
  }

  protected onDragLeave() {
    this.dragOver.set(false);
  }

  protected crfMin(): number {
    return this.outputFormat === "webm" ? 8 : 18;
  }

  protected crfMax(): number {
    return this.outputFormat === "webm" ? 50 : 40;
  }

  protected submit() {
    this.runConversion("download");
  }

  protected submitShare() {
    this.runConversion("share");
  }

  protected copyShareLink() {
    const url = this.shareUrl();
    if (!url) return;
    navigator.clipboard?.writeText(url).catch(() => {});
  }

  private runConversion(target: "download" | "share") {
    const f = this.file();
    if (!f) {
      this.error.set(this.t("chooseVideo"));
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.shareUrl.set(null);
    this.uploadPercent.set(0);
    this.downloadPercent.set(0);
    this.phase.set("uploading");

    const fd = new FormData();
    fd.append("video", f);
    fd.append("outputFormat", this.outputFormat);
    fd.append("mode", this.mode);
    fd.append("crf", String(this.crf));
    fd.append("bitrateKbps", String(this.bitrateKbps));
    fd.append("targetMb", String(this.targetMb));

    if (target === "share") {
      this.http
        .post<{ ok?: boolean; shareUrl?: string; error?: string }>("/api/convert-share", fd, {
          observe: "events",
          reportProgress: true,
          responseType: "json",
        })
        .subscribe({
          next: (event: HttpEvent<{ ok?: boolean; shareUrl?: string; error?: string }>) => {
            if (event.type === HttpEventType.UploadProgress) {
              const total = event.total ?? 0;
              if (total > 0) {
                this.uploadPercent.set(Math.round((event.loaded / total) * 100));
              }
              this.phase.set("uploading");
              return;
            }
            if (event.type === HttpEventType.DownloadProgress) {
              const total = event.total ?? 0;
              if (total > 0) {
                this.downloadPercent.set(Math.round((event.loaded / total) * 100));
              }
              this.phase.set("downloading");
              return;
            }
            if (event.type !== HttpEventType.Response) {
              if (this.uploadPercent() >= 100 && this.downloadPercent() === 0) {
                this.phase.set("processing");
              }
              return;
            }
            const body = event.body;
            if (!body) {
              this.busy.set(false);
              this.phase.set("idle");
              this.error.set(this.t("emptyResponse"));
              return;
            }
            if (body?.shareUrl) {
              this.shareUrl.set(body.shareUrl);
            } else {
              this.error.set(body?.error || this.t("conversionFailed"));
            }
            this.downloadPercent.set(100);
            this.busy.set(false);
            this.phase.set("idle");
          },
          error: (err: HttpErrorResponse) => {
            this.busy.set(false);
            this.phase.set("idle");
            const body = err.error;
            if (body instanceof Blob && body.type.includes("json")) {
              body.text().then((text) => {
                try {
                  const j = JSON.parse(text) as { error?: string };
                  this.error.set(j.error || err.message);
                } catch {
                  this.error.set(err.message);
                }
              });
              return;
            }
            this.error.set(
              err.status === 0
                ? this.t("networkError")
                : err.message || "Request failed."
            );
          },
        });
      return;
    }

    this.http
      .post("/api/convert", fd, {
        observe: "events",
        reportProgress: true,
        responseType: "blob",
      })
      .subscribe({
        next: (event: HttpEvent<Blob>) => {
          if (event.type === HttpEventType.UploadProgress) {
            const total = event.total ?? 0;
            if (total > 0) {
              this.uploadPercent.set(Math.round((event.loaded / total) * 100));
            }
            this.phase.set("uploading");
            return;
          }
          if (event.type === HttpEventType.DownloadProgress) {
            const total = event.total ?? 0;
            if (total > 0) {
              this.downloadPercent.set(Math.round((event.loaded / total) * 100));
            }
            this.phase.set("downloading");
            return;
          }
          if (event.type !== HttpEventType.Response) {
            if (this.uploadPercent() >= 100 && this.downloadPercent() === 0) {
              this.phase.set("processing");
            }
            return;
          }
          const res = event as HttpResponse<Blob>;
          const type = res.headers.get("content-type") || "";
          const body = res.body;
          if (!body) {
            this.busy.set(false);
            this.phase.set("idle");
            this.error.set(this.t("emptyResponse"));
            return;
          }
          if (type.includes("application/json")) {
            body.text().then((text) => {
              try {
                const j = JSON.parse(text) as { error?: string };
                this.error.set(j.error || this.t("conversionFailed"));
              } catch {
                this.error.set(this.t("conversionFailed"));
              }
              this.busy.set(false);
              this.phase.set("idle");
            });
            return;
          }
          const ext = this.outputFormat;
          const url = URL.createObjectURL(body);
          const a = document.createElement("a");
          a.href = url;
          a.download = `converted.${ext}`;
          a.click();
          URL.revokeObjectURL(url);
          this.downloadPercent.set(100);
          this.busy.set(false);
          this.phase.set("idle");
        },
        error: (err: HttpErrorResponse) => {
          this.busy.set(false);
          this.phase.set("idle");
          const body = err.error;
          if (body instanceof Blob && body.type.includes("json")) {
            body.text().then((text) => {
              try {
                const j = JSON.parse(text) as { error?: string };
                this.error.set(j.error || err.message);
              } catch {
                this.error.set(err.message);
              }
            });
            return;
          }
          this.error.set(
            err.status === 0
              ? this.t("networkError")
              : err.message || "Request failed."
          );
        },
      });
  }
}
