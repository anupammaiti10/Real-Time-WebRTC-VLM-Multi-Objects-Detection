import { io, Socket } from "socket.io-client";

export class WebRTCManager {
  private socket: Socket | null = null;
  private peerConnection: RTCPeerConnection | null = null;
  private roomId = "";
  private role: "viewer" | "streamer" = "viewer";
  private localStream: MediaStream | null = null;
  private remotePeerId: string | null = null;
  private negotiating = false;

  public onStream: ((stream: MediaStream) => void) | null = null;
  public onConnectionChange: ((connected: boolean) => void) | null = null;
  public onError: ((error: string) => void) | null = null;

  // Expose pc for metrics
  public get peer() {
    return this.peerConnection;
  }

  private readonly rtcConfiguration: RTCConfiguration = {
    iceServers: [
    // Use public STUN first
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun2.l.google.com:19302" },

    // TURN servers (from your provider)
    {
      urls: [
        "turn:relay1.expressturn.com:3478?transport=udp",
        "turn:relay1.expressturn.com:3478?transport=tcp",
        "turns:relay1.expressturn.com:5349?transport=tcp"
      ],
      username: "000000002071219259",
      credential: "Qk/XugO7mtkfnqmshtuG6uET/yk="
    }
  ]
  };

  async connect(roomId: string, role: "viewer" | "streamer"): Promise<void> {
    if (!roomId) {
      this.handleError("Room ID empty");
      return;
    }
    this.roomId = roomId;
    this.role = role;

    try {
     const serverUrl =
        window.location.protocol === "https:"
          ? `${window.location.protocol}//${window.location.hostname}`
          : `http://${window.location.hostname}:3001`;
      console.log("Connecting to signaling server:", serverUrl);
      this.socket = io(serverUrl, {
        transports: ["websocket", "polling"],
        path: "/socket.io",  // explicit to match proxy
      });


      this.setupSocketHandlers();

      this.socket.emit("join-room", roomId, role);
      console.log(`Joining room ${roomId} as ${role}`);
    } catch (e) {
      this.handleError(
        `Connection failed: ${e instanceof Error ? e.message : "Unknown"}`
      );
    }
  }

  private async ensurePeer(): Promise<RTCPeerConnection> {
    if (this.peerConnection) return this.peerConnection;

    this.peerConnection = new RTCPeerConnection(this.rtcConfiguration);

    this.peerConnection.onicecandidate = (event) => {
      if (event.candidate && this.socket) {
        this.socket.emit("webrtc-signal", this.roomId, {
          type: "ice-candidate",
          candidate: event.candidate,
        });
      }
    };

    this.peerConnection.ontrack = (event) => {
      const [remoteStream] = event.streams;
      if (remoteStream && this.onStream) {
        this.onStream(remoteStream);
      }
    };

    this.peerConnection.onconnectionstatechange = () => {
      const state = this.peerConnection?.connectionState;
      const connected = state === "connected";
      this.onConnectionChange?.(connected);
      if (state === "failed") {
        this.handleError("WebRTC connection failed");
      }
    };

    // Renegotiate when streamer adds tracks after initial answer
    this.peerConnection.onnegotiationneeded = async () => {
      if (this.role !== "streamer") return;
      if (this.negotiating) return;
      await this.sendRenegotiationOffer();
    };

    return this.peerConnection;
  }

  private setupSocketHandlers(): void {
    if (!this.socket) return;

    this.socket.on("connect", () => {
      console.log("Signaling connected");
    });

    this.socket.on("disconnect", () => {
      this.onConnectionChange?.(false);
    });

    this.socket.on("connect_error", (err) => {
      this.handleError(`Socket error: ${err.message}`);
    });

    this.socket.on("user-joined", (role: string, socketId: string) => {
      // Track remote peer id (opposite role)
      if (role !== this.role) {
        this.remotePeerId = socketId;
      }
    });

    this.socket.on("ready-to-connect", async (otherId: string) => {
      this.remotePeerId = otherId;
      if (this.role === "viewer") {
        await this.createAndSendOffer();
      }
    });

    this.socket.on("webrtc-signal", async (signal: any) => {
      await this.handleSignal(signal);
    });

    this.socket.on("user-left", () => {
      this.cleanupPeer();
      this.onConnectionChange?.(false);
    });
  }

  private async createAndSendOffer(): Promise<void> {
    const pc = await this.ensurePeer();
    try {
      this.negotiating = true;
      const offer = await pc.createOffer({
        offerToReceiveVideo: true,
        offerToReceiveAudio: false,
      });
      await pc.setLocalDescription(offer);

      this.socket?.emit("webrtc-signal", this.roomId, {
        type: "offer",
        offer,
      });
    } catch (e) {
      this.handleError(
        `Offer failed: ${e instanceof Error ? e.message : "Unknown"}`
      );
    } finally {
      this.negotiating = false;
    }
  }

  private async sendRenegotiationOffer(): Promise<void> {
    if (!this.peerConnection) return;
    await this.createAndSendOffer();
  }

  private async handleSignal(signal: any): Promise<void> {
    const pc = await this.ensurePeer();

    try {
      switch (signal.type) {
        case "offer":
          this.negotiating = true;
          await pc.setRemoteDescription(
            new RTCSessionDescription(signal.offer)
          );

            // If streamer already has local stream, ensure tracks added
          if (this.role === "streamer" && this.localStream) {
            for (const track of this.localStream.getTracks()) {
              if (!pc.getSenders().find((s) => s.track === track)) {
                pc.addTrack(track, this.localStream);
              }
            }
          }

          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          this.socket?.emit("webrtc-signal", this.roomId, {
            type: "answer",
            answer,
          });
          this.negotiating = false;
          break;

        case "answer":
          if (!pc.currentRemoteDescription) {
            await pc.setRemoteDescription(
              new RTCSessionDescription(signal.answer)
            );
          }
          break;

        case "ice-candidate":
          if (signal.candidate) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
            } catch (e) {
              console.warn("Add ICE candidate failed", e);
            }
          }
          break;
      }
    } catch (e) {
      this.handleError(
        `Signal handling failed: ${e instanceof Error ? e.message : "Unknown"}`
      );
    } finally {
      this.negotiating = false;
    }
  }

  async startStreaming(): Promise<MediaStream> {
    if (this.role !== "streamer")
      throw new Error("startStreaming only valid on streamer");

    if (this.localStream) return this.localStream;

    this.localStream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 640 },
        height: { ideal: 480 },
        frameRate: { ideal: 24, max: 30 },
        facingMode: "environment",
      },
      audio: false,
    });

    const pc = await this.ensurePeer();
    for (const track of this.localStream.getTracks()) {
      pc.addTrack(track, this.localStream);
    }

    // Trigger renegotiation if viewer already connected
    if (pc.signalingState === "stable") {
      await this.sendRenegotiationOffer();
    }
    return this.localStream;
  }

  stopStreaming(): void {
    this.localStream?.getTracks().forEach((t) => t.stop());
    this.localStream = null;
  }

  disconnect(): void {
    this.stopStreaming();
    this.cleanupPeer();
    this.socket?.disconnect();
  }

  private cleanupPeer(): void {
    if (this.peerConnection) {
      this.peerConnection.ontrack = null;
      this.peerConnection.onicecandidate = null;
      this.peerConnection.onconnectionstatechange = null;
      this.peerConnection.close();
      this.peerConnection = null;
    }
  }

  private handleError(msg: string) {
    console.error("WebRTC Error:", msg);
    this.onError?.(msg);
  }
}