package com.grupo03.chess;

import java.util.Arrays;
import java.util.List;

/**
 * The server's view of one match: the board, whose turn it is, and how it ended.
 *
 * <p>It is a pure value: the reducer folds the operation log into it and hands it to the
 * admission policy, so every decision is taken on the state produced by the operations
 * that entered before. Squares are indexed {@code a1 = 0 ... h8 = 63}, each one either
 * {@code ""} or {@code "<side><piece>"} ({@code wP}, {@code bK}, ...).
 *
 * <p>{@code result} is what the server believes; the client derives the same from the
 * moves it replays. Until
 * {@code SessionOperationAppender.appendSystem} exists (Fase 4), the server cannot emit a
 * {@code game_over} operation, so the result stays a derived fact on both sides.
 */
public record ChessState(
        List<String> squares,
        String sideToMove,
        String castling,
        int epSquare,
        int halfmove,
        int moveNumber,
        String result,
        String resultReason) {

    public static final int SQUARES = 64;

    /** The standard start: white to move, all castling rights, no en-passant square. */
    public static ChessState initial() {
        String[] board = new String[SQUARES];
        Arrays.fill(board, "");
        String back = "RNBQKBNR";
        for (int file = 0; file < 8; file++) {
            board[file] = "w" + back.charAt(file);
            board[8 + file] = "wP";
            board[48 + file] = "bP";
            board[56 + file] = "b" + back.charAt(file);
        }
        return new ChessState(List.of(board), "w", "KQkq", -1, 0, 1, null, null);
    }

    public String at(int square) {
        return square < 0 || square >= SQUARES ? "" : squares.get(square);
    }

    public boolean over() {
        return result != null;
    }

    public ChessState withResult(String newResult, String reason) {
        return new ChessState(squares, sideToMove, castling, epSquare, halfmove, moveNumber,
                newResult, reason);
    }
}
