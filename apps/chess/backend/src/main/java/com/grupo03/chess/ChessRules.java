package com.grupo03.chess;

import java.util.ArrayList;
import java.util.List;

/**
 * The rules, as the server applies them.
 *
 * <p>This is the half of the duplication the framework cannot remove: the client needs the
 * same rules to highlight legal moves, and Java and TypeScript share no code, only test
 * cases ({@code contracts/chess/*.cases.json} is where that pinning belongs next). What
 * keeps the two honest today is that both are written against the same cases and that the
 * server is the one that decides — a client that disagrees is wrong.
 *
 * <p>Deliberate simplifications, documented instead of hidden: promotion is always to a
 * queen, and draw by repetition / the fifty-move rule are not adjudicated (checkmate and
 * stalemate are).
 */
public final class ChessRules {

    private static final int[][] KNIGHT = {{1, 2}, {2, 1}, {2, -1}, {1, -2}, {-1, -2}, {-2, -1}, {-2, 1}, {-1, 2}};
    private static final int[][] KING = {{1, 0}, {1, 1}, {0, 1}, {-1, 1}, {-1, 0}, {-1, -1}, {0, -1}, {1, -1}};
    private static final int[][] ROOK_DIRS = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};
    private static final int[][] BISHOP_DIRS = {{1, 1}, {1, -1}, {-1, 1}, {-1, -1}};

    private ChessRules() {
    }

    // ---------------- coordinates ----------------

    public static int square(String coordinate) {
        if (coordinate == null || coordinate.length() != 2) {
            return -1;
        }
        int file = "abcdefgh".indexOf(coordinate.charAt(0));
        int rank = coordinate.charAt(1) - '1';
        return onBoard(file, rank) ? index(file, rank) : -1;
    }

    public static String coordinate(int square) {
        return "" + "abcdefgh".charAt(file(square)) + (rank(square) + 1);
    }

    static int file(int square) {
        return square % 8;
    }

    static int rank(int square) {
        return square / 8;
    }

    static boolean onBoard(int file, int rank) {
        return file >= 0 && file < 8 && rank >= 0 && rank < 8;
    }

    static int index(int file, int rank) {
        return rank * 8 + file;
    }

    static String side(String piece) {
        return piece.isEmpty() ? "" : piece.substring(0, 1);
    }

    static char type(String piece) {
        return piece.charAt(1);
    }

    // ---------------- move generation ----------------

    /** Squares the piece on {@code from} attacks, ignoring whether the move leaves the king in check. */
    public static List<Integer> targets(ChessState state, int from) {
        List<Integer> out = new ArrayList<>();
        if (from < 0 || from >= ChessState.SQUARES) {
            return out;
        }
        String piece = state.at(from);
        if (piece.isEmpty()) {
            return out;
        }

        String side = side(piece);
        int file = file(from);
        int rank = rank(from);

        switch (type(piece)) {
            case 'P' -> pawnTargets(state, side, file, rank, out);
            case 'N' -> jumpTargets(state, side, file, rank, KNIGHT, out);
            case 'K' -> {
                jumpTargets(state, side, file, rank, KING, out);
                castlingTargets(state, side, file, rank, out);
            }
            case 'R' -> slideTargets(state, side, file, rank, ROOK_DIRS, out);
            case 'B' -> slideTargets(state, side, file, rank, BISHOP_DIRS, out);
            case 'Q' -> {
                slideTargets(state, side, file, rank, ROOK_DIRS, out);
                slideTargets(state, side, file, rank, BISHOP_DIRS, out);
            }
            default -> {
            }
        }
        return out;
    }

    private static void pawnTargets(ChessState state, String side, int file, int rank, List<Integer> out) {
        int dir = side.equals("w") ? 1 : -1;
        int startRank = side.equals("w") ? 1 : 6;

        if (onBoard(file, rank + dir) && state.at(index(file, rank + dir)).isEmpty()) {
            out.add(index(file, rank + dir));
            if (rank == startRank && state.at(index(file, rank + 2 * dir)).isEmpty()) {
                out.add(index(file, rank + 2 * dir));
            }
        }

        for (int df : new int[]{-1, 1}) {
            int targetFile = file + df;
            int targetRank = rank + dir;
            if (!onBoard(targetFile, targetRank)) {
                continue;
            }
            int target = index(targetFile, targetRank);
            String there = state.at(target);
            if (!there.isEmpty() && !side(there).equals(side)) {
                out.add(target);
            } else if (there.isEmpty() && target == state.epSquare()) {
                out.add(target);
            }
        }
    }

    private static void jumpTargets(ChessState state, String side, int file, int rank,
                                    int[][] offsets, List<Integer> out) {
        for (int[] offset : offsets) {
            int targetFile = file + offset[0];
            int targetRank = rank + offset[1];
            if (!onBoard(targetFile, targetRank)) {
                continue;
            }
            String there = state.at(index(targetFile, targetRank));
            if (there.isEmpty() || !side(there).equals(side)) {
                out.add(index(targetFile, targetRank));
            }
        }
    }

    private static void slideTargets(ChessState state, String side, int file, int rank,
                                     int[][] directions, List<Integer> out) {
        for (int[] direction : directions) {
            int targetFile = file + direction[0];
            int targetRank = rank + direction[1];
            while (onBoard(targetFile, targetRank)) {
                String there = state.at(index(targetFile, targetRank));
                if (there.isEmpty()) {
                    out.add(index(targetFile, targetRank));
                } else {
                    if (!side(there).equals(side)) {
                        out.add(index(targetFile, targetRank));
                    }
                    break;
                }
                targetFile += direction[0];
                targetRank += direction[1];
            }
        }
    }

    /** Kingside (g-file) and queenside (c-file), only across empty squares nobody attacks. */
    private static void castlingTargets(ChessState state, String side, int file, int rank, List<Integer> out) {
        if (file != 4) {
            return;
        }
        boolean white = side.equals("w");
        int home = white ? 0 : 7;
        if (rank != home) {
            return;
        }

        boolean kingsideRight = state.castling().contains(white ? "K" : "k");
        boolean queensideRight = state.castling().contains(white ? "Q" : "q");
        String rook = side + "R";
        String enemy = white ? "b" : "w";

        if (kingsideRight
                && state.at(index(5, home)).isEmpty()
                && state.at(index(6, home)).isEmpty()
                && state.at(index(7, home)).equals(rook)
                && !attacked(state.squares(), index(4, home), enemy)
                && !attacked(state.squares(), index(5, home), enemy)
                && !attacked(state.squares(), index(6, home), enemy)) {
            out.add(index(6, home));
        }

        if (queensideRight
                && state.at(index(1, home)).isEmpty()
                && state.at(index(2, home)).isEmpty()
                && state.at(index(3, home)).isEmpty()
                && state.at(index(0, home)).equals(rook)
                && !attacked(state.squares(), index(4, home), enemy)
                && !attacked(state.squares(), index(3, home), enemy)
                && !attacked(state.squares(), index(2, home), enemy)) {
            out.add(index(2, home));
        }
    }

    /** Whether {@code bySide} attacks {@code square} in this position. */
    public static boolean attacked(List<String> squares, int square, String bySide) {
        int file = file(square);
        int rank = rank(square);

        int pawnRank = bySide.equals("w") ? rank - 1 : rank + 1;
        for (int df : new int[]{-1, 1}) {
            int pawnFile = file + df;
            if (onBoard(pawnFile, pawnRank) && squares.get(index(pawnFile, pawnRank)).equals(bySide + "P")) {
                return true;
            }
        }

        for (int[] offset : KNIGHT) {
            int f = file + offset[0];
            int r = rank + offset[1];
            if (onBoard(f, r) && squares.get(index(f, r)).equals(bySide + "N")) {
                return true;
            }
        }

        for (int[] offset : KING) {
            int f = file + offset[0];
            int r = rank + offset[1];
            if (onBoard(f, r) && squares.get(index(f, r)).equals(bySide + "K")) {
                return true;
            }
        }

        if (rayAttacked(squares, file, rank, ROOK_DIRS, bySide, 'R')) {
            return true;
        }
        return rayAttacked(squares, file, rank, BISHOP_DIRS, bySide, 'B');
    }

    private static boolean rayAttacked(List<String> squares, int file, int rank,
                                       int[][] directions, String bySide, char slider) {
        for (int[] direction : directions) {
            int f = file + direction[0];
            int r = rank + direction[1];
            while (onBoard(f, r)) {
                String piece = squares.get(index(f, r));
                if (!piece.isEmpty()) {
                    if (side(piece).equals(bySide)) {
                        char t = type(piece);
                        if (t == slider || t == 'Q') {
                            return true;
                        }
                    }
                    break;
                }
                f += direction[0];
                r += direction[1];
            }
        }
        return false;
    }

    /** Whether the side's king stands on an attacked square. */
    public static boolean inCheck(List<String> squares, String side) {
        int king = squares.indexOf(side + "K");
        return king >= 0 && attacked(squares, king, side.equals("w") ? "b" : "w");
    }

    /** Moves that are legal right now: pseudo-legal and not leaving your own king checked. */
    public static List<int[]> legalMoves(ChessState state) {
        List<int[]> out = new ArrayList<>();
        if (state.over()) {
            return out;
        }
        for (int from = 0; from < ChessState.SQUARES; from++) {
            String piece = state.at(from);
            if (piece.isEmpty() || !side(piece).equals(state.sideToMove())) {
                continue;
            }
            for (int to : targets(state, from)) {
                if (isLegal(state, from, to)) {
                    out.add(new int[]{from, to});
                }
            }
        }
        return out;
    }

    public static boolean isLegal(ChessState state, int from, int to) {
        if (state.over() || from < 0 || to < 0) {
            return false;
        }
        String piece = state.at(from);
        if (piece.isEmpty() || !side(piece).equals(state.sideToMove())) {
            return false;
        }
        if (!targets(state, from).contains(to)) {
            return false;
        }
        return !inCheck(play(state, from, to).squares(), side(piece));
    }

    /** Applies a move the caller already proved legal, and resolves the game if it ended it. */
    public static ChessState apply(ChessState state, int from, int to) {
        ChessState next = play(state, from, to);
        String opponent = next.sideToMove();
        if (legalMoves(next).isEmpty()) {
            return inCheck(next.squares(), opponent)
                    ? next.withResult(opponent.equals("w") ? "BLACK_WIN" : "WHITE_WIN", "checkmate")
                    : next.withResult("DRAW", "stalemate");
        }
        return next;
    }

    /** The side that resigns loses; the caller already checked who that side is. */
    public static ChessState resigned(ChessState state, String side) {
        if (state.over()) {
            return state;
        }
        return state.withResult(side.equals("w") ? "BLACK_WIN" : "WHITE_WIN", "resign");
    }

    /** Board update only: side to move flips, but no result is adjudicated (see {@link #apply}). */
    static ChessState play(ChessState state, int from, int to) {
        List<String> board = new ArrayList<>(state.squares());
        String piece = board.get(from);
        String side = side(piece);
        char type = type(piece);
        boolean capture = !board.get(to).isEmpty();
        int epSquare = -1;

        // En passant: the captured pawn is beside the destination, not on it.
        if (type == 'P' && to == state.epSquare() && !capture) {
            board.set(index(file(to), rank(from)), "");
            capture = true;
        }

        // Castling moves two pieces; the rights are dropped below by the king's move.
        if (type == 'K' && Math.abs(file(to) - file(from)) == 2) {
            int home = rank(from);
            boolean kingside = file(to) > file(from);
            int rookFrom = index(kingside ? 7 : 0, home);
            int rookTo = index(kingside ? 5 : 3, home);
            board.set(rookTo, board.get(rookFrom));
            board.set(rookFrom, "");
        }

        // Promotion is always to a queen (documented simplification).
        String placed = piece;
        if (type == 'P' && (rank(to) == 7 || rank(to) == 0)) {
            placed = side + "Q";
        }

        board.set(from, "");
        board.set(to, placed);

        if (type == 'P' && Math.abs(rank(to) - rank(from)) == 2) {
            epSquare = index(file(from), (rank(from) + rank(to)) / 2);
        }

        return new ChessState(List.copyOf(board),
                side.equals("w") ? "b" : "w",
                castlingAfter(state.castling(), from, to, type, capture),
                epSquare,
                type == 'P' || capture ? 0 : state.halfmove() + 1,
                // The move number counts full moves, so it advances when black has moved.
                side.equals("b") ? state.moveNumber() + 1 : state.moveNumber(),
                null, null);
    }

    /** A king or a rook leaving home drops that right; so does capturing a rook on its home square. */
    private static String castlingAfter(String rights, int from, int to, char type, boolean capture) {
        StringBuilder next = new StringBuilder(rights);

        // A king move drops both rights of its own colour, wherever it goes.
        if (type == 'K' && from == 4) {
            remove(next, "KQ");
        }
        if (type == 'K' && from == 60) {
            remove(next, "kq");
        }

        // A rook leaving its home square drops that side's right...
        if (from == 0) {
            remove(next, "Q");
        }
        if (from == 7) {
            remove(next, "K");
        }
        if (from == 56) {
            remove(next, "q");
        }
        if (from == 63) {
            remove(next, "k");
        }

        // ...and so does capturing a rook that never moved.
        if (capture && to == 0) {
            remove(next, "Q");
        }
        if (capture && to == 7) {
            remove(next, "K");
        }
        if (capture && to == 56) {
            remove(next, "q");
        }
        if (capture && to == 63) {
            remove(next, "k");
        }

        return next.isEmpty() ? "-" : next.toString();
    }

    private static void remove(StringBuilder rights, String letters) {
        for (char letter : letters.toCharArray()) {
            int position = rights.indexOf(String.valueOf(letter));
            if (position >= 0) {
                rights.deleteCharAt(position);
            }
        }
    }
}
