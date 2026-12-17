package com.grupo03.chess;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * Application 2 of the framework: a two-player chess match.
 *
 * <p>The domain is authoritative, which is what makes this a second instance rather than
 * another editor: the server keeps the board (a {@code SessionStateReducer}) and decides
 * whether a move may enter the log (an {@code OperationAdmissionPolicy}). The framework
 * still owns everything else — identity, rooms, ordering, the WebSocket protocol.
 *
 * <p>A deployment hosts one application ({@code collab3d.app-type=chess}), and this app
 * writes no join bean: the entry rule is the configuration
 * ({@code collab3d.session.join.mode=code}).
 */
@SpringBootApplication
public class ChessApplication {

    public static void main(String[] args) {
        SpringApplication.run(ChessApplication.class, args);
    }
}
