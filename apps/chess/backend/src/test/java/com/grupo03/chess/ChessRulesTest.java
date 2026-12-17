package com.grupo03.chess;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.Test;

/**
 * The cases the TypeScript engine must also pass. They are the contract between the two
 * implementations: the server decides, but a client that disagrees highlights moves that
 * will be refused.
 */
class ChessRulesTest {

    private static final int E2 = ChessRules.square("e2");
    private static final int E4 = ChessRules.square("e4");
    private static final int E5 = ChessRules.square("e5");

    @Test
    void coordinatesRoundTrip() {
        assertThat(ChessRules.square("a1")).isZero();
        assertThat(ChessRules.square("h8")).isEqualTo(63);
        assertThat(ChessRules.coordinate(ChessRules.square("e2"))).isEqualTo("e2");
        assertThat(ChessRules.square("z9")).isEqualTo(-1);
    }

    @Test
    void theOpeningPositionHasTwentyLegalMoves() {
        assertThat(ChessRules.legalMoves(ChessState.initial())).hasSize(20);
    }

    @Test
    void aPawnCanMoveTwoSquaresOnItsFirstMoveOnly() {
        ChessState start = ChessState.initial();

        assertThat(ChessRules.isLegal(start, E2, E4)).isTrue();
        assertThat(ChessRules.isLegal(start, E2, E5)).isFalse();

        ChessState afterFirst = ChessRules.apply(start, E2, E4);
        int e3 = ChessRules.square("e3");
        assertThat(ChessRules.isLegal(afterFirst, E4, e3)).isFalse();
    }

    @Test
    void activatingAQueenOpensTheDiagonalForItsBishop() {
        ChessState afterE4 = ChessRules.apply(ChessState.initial(), E2, E4);

        // f1 bishop now has e2, d3, c4, b5, a6 available.
        assertThat(ChessRules.targets(afterE4, ChessRules.square("f1")))
                .contains(ChessRules.square("c4"));
    }

    @Test
    void castlingIsLegalOnceThePathIsClear() {
        ChessState position = position("Ke1 Rh1 ke8", "K", "w");

        assertThat(ChessRules.targets(position, ChessRules.square("e1")))
                .contains(ChessRules.square("g1"));
        assertThat(ChessRules.isLegal(position, ChessRules.square("e1"), ChessRules.square("g1")))
                .isTrue();
    }

    @Test
    void castlingThroughAnAttackedSquareIsRefused() {
        ChessState position = position("Ke1 Rh1 ke8 rf8", "K", "w");

        assertThat(ChessRules.targets(position, ChessRules.square("e1")))
                .doesNotContain(ChessRules.square("g1"));
    }

    @Test
    void castlingMovesTheRookToo() {
        ChessState position = position("Ke1 Rh1 ke8", "K", "w");
        ChessState castled = ChessRules.apply(position, ChessRules.square("e1"), ChessRules.square("g1"));

        assertThat(castled.at(ChessRules.square("g1"))).isEqualTo("wK");
        assertThat(castled.at(ChessRules.square("f1"))).isEqualTo("wR");
        assertThat(castled.at(ChessRules.square("h1"))).isEmpty();
        assertThat(castled.castling()).isEqualTo("-");
    }

    @Test
    void enPassantCapturesThePawnBesideTheDestination() {
        ChessState position = withPieces("Ke1 ke8 Pe5 pd5", "w");
        int d6 = ChessRules.square("d6");
        ChessState withEp = new ChessState(position.squares(), "w", "-", d6, 0, 30, null, null);

        assertThat(ChessRules.isLegal(withEp, ChessRules.square("e5"), d6)).isTrue();

        ChessState captured = ChessRules.apply(withEp, ChessRules.square("e5"), d6);
        assertThat(captured.at(d6)).isEqualTo("wP");
        assertThat(captured.at(ChessRules.square("d5"))).isEmpty();
    }

    @Test
    void aPawnReachingTheLastRankBecomesAQueen() {
        ChessState position = withPieces("Ke1 ka8 Pa7", "w");

        ChessState promoted = ChessRules.apply(position, ChessRules.square("a7"), ChessRules.square("a8"));

        assertThat(promoted.at(ChessRules.square("a8"))).isEqualTo("wQ");
    }

    @Test
    void aPieceMayNotExposeItsOwnKing() {
        // White king e1, white rook e2, black rook e8: leaving the e-file exposes the king.
        ChessState pinned = withPieces("Ke1 Re2 kd8 re8", "w");

        assertThat(ChessRules.isLegal(pinned, ChessRules.square("e2"), ChessRules.square("a2"))).isFalse();
        assertThat(ChessRules.isLegal(pinned, ChessRules.square("e2"), ChessRules.square("e8"))).isTrue();
    }

    @Test
    void foolsMateIsCheckmate() {
        ChessState position = ChessState.initial();
        position = ChessRules.apply(position, ChessRules.square("f2"), ChessRules.square("f3"));
        position = ChessRules.apply(position, ChessRules.square("e7"), ChessRules.square("e5"));
        position = ChessRules.apply(position, ChessRules.square("g2"), ChessRules.square("g4"));
        position = ChessRules.apply(position, ChessRules.square("d8"), ChessRules.square("h4"));

        assertThat(position.over()).isTrue();
        assertThat(position.result()).isEqualTo("BLACK_WIN");
        assertThat(position.resultReason()).isEqualTo("checkmate");
        assertThat(ChessRules.legalMoves(position)).isEmpty();
    }

    @Test
    void aSideWithNoLegalMoveAndNoCheckIsStalemated() {
        // Black king h8, white king f7, white queen g6: every square is covered, nothing checks.
        ChessState position = withPieces("kh8 Kf7 Qg6", "b");

        assertThat(ChessRules.inCheck(position.squares(), "b")).isFalse();
        assertThat(ChessRules.legalMoves(position)).isEmpty();
    }

    /** Builds an empty board from "Pe5"-style tokens; a lowercase first letter is black. */
    private static ChessState withPieces(String tokens, String sideToMove) {
        List<String> squares = new ArrayList<>(Arrays.asList(new String[ChessState.SQUARES]));
        squares.replaceAll(piece -> "");

        for (String token : tokens.split(" ")) {
            if (token.isBlank()) {
                continue;
            }
            String color = Character.isUpperCase(token.charAt(0)) ? "w" : "b";
            char type = Character.toUpperCase(token.charAt(0));
            int square = ChessRules.square(token.substring(1));
            squares.set(square, color + type);
        }

        return new ChessState(List.copyOf(squares), sideToMove, "-", -1, 0, 1, null, null);
    }

    private static ChessState position(String tokens, String castling, String sideToMove) {
        ChessState base = withPieces(tokens, sideToMove);
        return new ChessState(base.squares(), sideToMove, castling, -1, 0, 1, null, null);
    }
}
