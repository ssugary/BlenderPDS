package dev.collab3d.service.user;

import dev.collab3d.model.EmailConfirmationToken;
import dev.collab3d.model.FriendRequest;
import dev.collab3d.model.Role;
import dev.collab3d.model.User;
import dev.collab3d.repository.EmailConfirmationTokenRepository;
import dev.collab3d.repository.FriendRequestRepository;
import dev.collab3d.repository.UserRepository;
import dev.collab3d.service.mail.EmailService;
import dev.collab3d.service.session.SessionService;
import jakarta.persistence.EntityNotFoundException;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * {@link UserService} on top of JPA.
 *
 * <p>Registration generates the confirmation token and sends the e-mail inside the
 * same transaction: if the SMTP call fails, the user is rolled back with it, so no
 * account is left waiting for a link that was never sent. The token is valid for 24
 * hours.
 *
 * <p>Deleting an account also removes what points at it — tokens, friend requests,
 * mutual friendships and the rooms it hosted — because those foreign keys do not
 * cascade. The operation log survives; only the author reference is dropped.
 */
@Service
@RequiredArgsConstructor
public class UserServiceImpl implements UserService {

    /** Lifetime of the confirmation link sent by e-mail. */
    private static final Duration CONFIRM_TOKEN_TTL = Duration.ofHours(24);

    private final UserRepository userRepository;
    private final EmailConfirmationTokenRepository confirmationTokenRepository;
    private final FriendRequestRepository friendRequestRepository;
    private final PasswordEncoder passwordEncoder;
    private final EmailService emailService;
    /** Collaborative rooms: a user must not be deleted leaving FKs behind. */
    private final SessionService sessionService;

    @Override
    @Transactional
    public User register(String nickname, String email, String rawPassword) {
        User user = new User();
        user.setNickname(nickname);
        user.setEmail(email);
        user.setRole(Role.USER);
        user.setEmailVerified(false);
        User created = create(user, rawPassword);

        sendConfirmation(created);
        return created;
    }

    /**
     * The token is generated and the e-mail is sent INSIDE the transaction: if SMTP
     * fails, nothing is persisted and the client gets the error instead of a
     * registration that is orphaned and can never be confirmed.
     */
    private void sendConfirmation(User user) {
        EmailConfirmationToken token = new EmailConfirmationToken();
        token.setToken(UUID.randomUUID().toString());
        token.setUser(user);
        token.setExpiresAt(Instant.now().plus(CONFIRM_TOKEN_TTL));
        confirmationTokenRepository.save(token);
        emailService.sendConfirmationEmail(user, token.getToken());
    }

    @Override
    @Transactional
    public Optional<User> confirmEmailByToken(String token) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        return confirmationTokenRepository.findByToken(token)
                .filter(t -> t.getExpiresAt().isAfter(Instant.now()))
                .map(t -> {
                    User user = t.getUser();
                    user.setEmailVerified(true);
                    confirmationTokenRepository.delete(t);
                    return userRepository.save(user);
                });
    }

    @Override
    @Transactional
    public User create(User user, String rawPassword) {
        if (user.getRole() == null) {
            user.setRole(Role.USER);
        }
        user.setPasswordHash(passwordEncoder.encode(rawPassword));
        return userRepository.save(user);
    }

    @Override
    public Optional<User> getById(Long id) {
        return userRepository.findById(id);
    }

    @Override
    public Optional<User> getByEmail(String email) {
        return userRepository.findByEmail(email);
    }

    @Override
    public List<User> getAll() {
        return userRepository.findAll();
    }

    @Override
    @Transactional(readOnly = true)
    public Page<User> searchByNickname(String nickname, Pageable pageable) {
        return userRepository.findByNicknameContainingIgnoreCase(nickname, pageable);
    }

    @Override
    @Transactional
    public User update(User user) {
        User existing = findOrThrow(user.getId());
        existing.setNickname(user.getNickname());
        existing.setEmail(user.getEmail());
        if (user.getRole() != null) {
            existing.setRole(user.getRole());
        }

        return userRepository.save(existing);
    }

    @Override
    @Transactional
    public void changePassword(Long id, String rawPassword) {
        User user = findOrThrow(id);
        user.setPasswordHash(passwordEncoder.encode(rawPassword));
        userRepository.save(user);
    }

    @Override
    @Transactional
    public void confirmEmail(Long id) {
        User user = findOrThrow(id);
        user.setEmailVerified(true);
        userRepository.save(user);
    }

    @Override
    @Transactional
    public void delete(Long id) {
        User user = findOrThrow(id);
        removeFromFriendsLists(user);
        friendRequestRepository.deleteBySenderId(user.getId());
        friendRequestRepository.deleteByReceiverId(user.getId());
        confirmationTokenRepository.deleteByUser(user);
        sessionService.deleteAllForUser(user.getId());
        userRepository.delete(user);
    }

    /**
     * user_friends FK: Hibernate deletes on its own the rows where the user is the
     * OWNER (user_id), but the ones where they are the FRIEND (friend_id) stay —
     * remove the user from every friend's list first, otherwise the DELETE violates
     * the constraint.
     */
    private void removeFromFriendsLists(User user) {
        for (User friend : Set.copyOf(user.getFriendList())) {
            friend.getFriendList().remove(user);
            userRepository.save(friend);
        }
    }

    // ---------------- Friend requests ----------------

    @Override
    @Transactional
    public FriendRequest sendFriendRequest(Long senderId, Long receiverId) {
        if (senderId != null && senderId.equals(receiverId)) {
            throw new IllegalArgumentException("Não é possível enviar pedido de amizade para si mesmo");
        }
        User sender = findOrThrow(senderId);
        User receiver = findOrThrow(receiverId);
        requireNoExistingLink(senderId, receiverId, sender, receiver);
        FriendRequest request = new FriendRequest();
        request.setSender(sender);
        request.setReceiver(receiver);
        return friendRequestRepository.save(request);
    }

    private void requireNoExistingLink(Long senderId, Long receiverId, User sender, User receiver) {
        if (sender.getFriendList().contains(receiver)) {
            throw new IllegalStateException("Usuários já são amigos");
        }
        if (friendRequestRepository.findBySenderIdAndReceiverId(senderId, receiverId).isPresent()) {
            throw new IllegalStateException("Já existe um pedido de amizade pendente para este usuário");
        }
        if (friendRequestRepository.findBySenderIdAndReceiverId(receiverId, senderId).isPresent()) {
            throw new IllegalStateException(
                    "Este usuário já te enviou um pedido — aceite o pedido dele em vez de enviar outro");
        }
    }

    @Override
    @Transactional
    public FriendRequest acceptFriendRequest(Long requestId, Long receiverId) {
        FriendRequest request = findRequestReceivedBy(requestId, receiverId);
        User sender = request.getSender();
        User receiver = request.getReceiver();
        // friendship is mutual: both gain the other in their list
        sender.getFriendList().add(receiver);
        receiver.getFriendList().add(sender);
        userRepository.save(sender);
        userRepository.save(receiver);
        friendRequestRepository.delete(request); // consumed
        return request;
    }

    @Override
    @Transactional
    public FriendRequest rejectFriendRequest(Long requestId, Long receiverId) {
        FriendRequest request = findRequestReceivedBy(requestId, receiverId);
        friendRequestRepository.delete(request);
        return request;
    }

    @Override
    @Transactional
    public FriendRequest cancelFriendRequest(Long requestId, Long senderId) {
        FriendRequest request = friendRequestRepository.findById(requestId)
                .filter(r -> senderId != null && senderId.equals(r.getSender().getId()))
                .orElseThrow(() -> new EntityNotFoundException("Pedido de amizade não encontrado: " + requestId));
        friendRequestRepository.delete(request);
        return request;
    }

    @Override
    @Transactional(readOnly = true)
    public List<FriendRequest> getPendingFriendRequests(Long userId) {
        findOrThrow(userId);
        return friendRequestRepository.findByReceiverIdOrderByCreatedAtDesc(userId);
    }

    @Override
    @Transactional(readOnly = true)
    public List<FriendRequest> getSentFriendRequests(Long userId) {
        findOrThrow(userId);
        return friendRequestRepository.findBySenderIdOrderByCreatedAtDesc(userId);
    }

    @Override
    @Transactional(readOnly = true)
    public List<User> getFriendList(Long userId) {
        return List.copyOf(findOrThrow(userId).getFriendList());
    }

    @Override
    @Transactional
    public void removeFriend(Long userId, Long friendId) {
        User user = findOrThrow(userId);
        User friend = findOrThrow(friendId);
        if (!user.getFriendList().remove(friend)) {
            throw new IllegalStateException("Usuários não são amigos");
        }
        friend.getFriendList().remove(user);
        userRepository.save(user);
        userRepository.save(friend);
    }

    /** The request was received by receiverId (or 404 — it does not leak third parties' requests). */
    private FriendRequest findRequestReceivedBy(Long requestId, Long receiverId) {
        return friendRequestRepository.findById(requestId)
                .filter(r -> receiverId != null && receiverId.equals(r.getReceiver().getId()))
                .orElseThrow(() -> new EntityNotFoundException("Pedido de amizade não encontrado: " + requestId));
    }

    private User findOrThrow(Long id) {
        return userRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Usuário não encontrado: " + id));
    }
}
