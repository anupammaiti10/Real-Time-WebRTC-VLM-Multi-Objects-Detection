import { io, Socket } from "socket.io-client";

export class WebRTCManager {
  private socket: Socket | null = null;
  private peerConnection: RTCPeerConnection | null = null;
  private roomId: string = "";
  private role: "viewer" | "streamer" = "viewer";
  private localStream: MediaStream | null = null;

  public onStream: ((stream: MediaStream) => void) | null = null;
  public onConnectionChange: ((connected: boolean) => void) | null = null;
  public onError: ((error: string) => void) | null = null;

  private readonly rtcConfiguration: RTCConfiguration = {
    iceServers:[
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
    this.roomId = roomId;
    this.role = role;

    try {
      // Connect to signaling server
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

      // Join room
      this.socket.emit("join-room", roomId, role);
      console.log(`Joining room ${roomId} as ${role}`);
    } catch (error) {
      this.handleError(
        `Connection failed: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
    }
  }

  private setupSocketHandlers(): void {
    if (!this.socket) return;

    this.socket.on("connect", () => {
      console.log("Connected to signaling server");
    });

    this.socket.on("ready-to-connect", (remoteId: string) => {
      console.log("Ready to connect with:", remoteId);
      if (this.role === "viewer") {
        this.createOffer(remoteId);
      }
    });

    this.socket.on("webrtc-signal", async (signal: any, remoteId: string) => {
      console.log("Received WebRTC signal:", signal.type);
      await this.handleSignal(signal, remoteId);
    });

    this.socket.on("user-joined", (role: string, userId: string) => {
      console.log(`User joined: ${role} (${userId})`);
      if (this.role === "streamer" && role === "viewer") {
        // Streamer should wait for viewer to initiate
        console.log("Viewer joined, waiting for connection...");
      }
    });

    this.socket.on("user-left", () => {
      console.log("Remote user left");
      this.cleanup();
      this.onConnectionChange?.(false);
    });

    this.socket.on("disconnect", () => {
      console.log("Disconnected from signaling server");
      this.onConnectionChange?.(false);
    });

    this.socket.on("connect_error", (error) => {
      console.error("Socket connection error:", error);
      this.handleError(`Connection error: ${error.message}`);
    });
  }

  private async createPeerConnection(): Promise<RTCPeerConnection> {
    const pc = new RTCPeerConnection(this.rtcConfiguration);

    pc.onicecandidate = (event) => {
      if (event.candidate && this.socket) {
        console.log("Sending ICE candidate");
        this.socket.emit("webrtc-signal", this.roomId, {
          type: "ice-candidate",
          candidate: event.candidate,
        });
      }
    };

    pc.ontrack = (event) => {
      console.log(
        "Received remote stream with tracks:",
        event.streams[0].getTracks().length
      );
      const [remoteStream] = event.streams;
      this.onStream?.(remoteStream);
    };

    pc.onconnectionstatechange = () => {
      console.log("Connection state:", pc.connectionState);
      const connected = pc.connectionState === "connected";
      this.onConnectionChange?.(connected);

      if (pc.connectionState === "failed") {
        this.handleError("WebRTC connection failed");
      }
    };

    pc.oniceconnectionstatechange = () => {
      console.log("ICE connection state:", pc.iceConnectionState);
    };

    return pc;
  }

  private async createOffer(remoteId?: string): Promise<void> {
    try {
      console.log("Creating offer...");
      this.peerConnection = await this.createPeerConnection();

      const offer = await this.peerConnection.createOffer({
        offerToReceiveVideo: true,
        offerToReceiveAudio: false,
      });

      await this.peerConnection.setLocalDescription(offer);

      this.socket?.emit(
        "webrtc-signal",
        this.roomId,
        {
          type: "offer",
          offer: offer,
        },
        remoteId  
      );

      console.log("Offer sent");
    } catch (error) {
      this.handleError(
        `Failed to create offer: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
    }
  }

  private async handleSignal(signal: any, remoteId: string): Promise<void> {
    try {
      if (!this.peerConnection) {
        console.log("Creating peer connection for signal handling...");
        this.peerConnection = await this.createPeerConnection();
      }

      switch (signal.type) {
        case "offer":
          console.log("Handling offer...");
          await this.peerConnection.setRemoteDescription(
            new RTCSessionDescription(signal.offer)
          );

          // Add local stream if we're the streamer
          if (this.role === "streamer" && this.localStream) {
            this.localStream.getTracks().forEach((track) => {
              this.peerConnection?.addTrack(track, this.localStream!);
            });
          }

          const answer = await this.peerConnection.createAnswer();
          await this.peerConnection.setLocalDescription(answer);

          this.socket?.emit(
            "webrtc-signal",
            this.roomId,
            {
              type: "answer",
              answer: answer,
            },
            remoteId
          );

          console.log("Answer sent");
          break;

        case "answer":
          console.log("Handling answer...");
          await this.peerConnection.setRemoteDescription(
            new RTCSessionDescription(signal.answer)
          );
          break;

        case "ice-candidate":
          console.log("Adding ICE candidate...");
          await this.peerConnection.addIceCandidate(
            new RTCIceCandidate(signal.candidate)
          );
          break;
      }
    } catch (error) {
      this.handleError(
        `Signal handling failed: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
    }
  }

  async startStreaming(): Promise<MediaStream> {
    try {
      console.log("Starting camera stream...");

      const stream = await window.navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640, max: 1280 },
          height: { ideal: 480, max: 720 },
          frameRate: { ideal: 15, max: 30 },
          facingMode: "environment", // Use back camera on mobile
        },
        audio: true,
      });

      console.log("Got camera stream with tracks:", stream.getTracks().length);
      this.localStream = stream;

      // Add stream tracks to peer connection if it exists
      if (this.peerConnection) {
        stream.getTracks().forEach((track) => {
          console.log("Adding track to peer connection:", track.kind);
          this.peerConnection?.addTrack(track, stream);
        });
      }

      return stream;
    } catch (error) {
      this.handleError(
        `Failed to start streaming: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
      throw error;
    }
  }

  stopStreaming() {
    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        track.stop();
        console.log("Stopped track:", track.kind);
      });
      this.localStream = null;
    }

    // Remove tracks from peer connection
    this.peerConnection?.getSenders().forEach((sender) => {
      if (sender.track) {
        this.peerConnection?.removeTrack(sender);
      }
    });
  }

  disconnect(): void {
    console.log("Disconnecting WebRTC...");
    this.stopStreaming();
    this.cleanup();
    this.socket?.disconnect();
  }

  private cleanup(): void {
    if (this.peerConnection) {
      this.peerConnection.close();
      this.peerConnection = null;
    }
  }

  private handleError(error: string): void {
    console.error("WebRTC Error:", error);
    this.onError?.(error);
  }
}
