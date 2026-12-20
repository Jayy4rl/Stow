//! Types, error codes and storage keys for the challenge contract.

use soroban_sdk::{contracterror, contracttype, Address, String, Vec};

/// Contract error codes.
///
/// Keep these stable and append-only — clients and the indexer map to them.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// An amount is invalid for the operation.
    InvalidAmount = 1,
    /// A challenge parameter is out of range (see [`ChallengeConfig`]).
    InvalidParameters = 2,
    /// The deadline is not in the future.
    InvalidTimestamp = 3,
    /// The challenge or participant does not exist.
    NotFound = 4,
    /// The address has already joined this challenge.
    AlreadyJoined = 5,
    /// The address has not joined this challenge.
    NotAParticipant = 6,
    /// The challenge has reached `max_participants`.
    ChallengeFull = 7,
    /// The deadline has passed: joins and deposits are closed.
    ChallengeEnded = 8,
    /// The deadline has not passed yet: settlement is not open.
    ChallengeNotEnded = 9,
    /// The participant has already been settled.
    AlreadySettled = 10,
    /// An arithmetic operation overflowed.
    Overflow = 11,
    /// The caller is not allowed to perform this action.
    Unauthorized = 12,
    /// A reward-split share list is malformed (see
    /// [`crate::reward_split::validate`]).
    InvalidSplit = 13,
    /// No reward split has been configured for the challenge.
    SplitNotConfigured = 14,
    /// The reward split was already distributed.
    SplitAlreadyDistributed = 15,
    /// The challenge is fully settled; its reward pool is gone.
    ChallengeClosed = 16,
    /// No entry fee has been configured for the challenge.
    EntryFeeNotConfigured = 17,
    /// A leaderboard score is negative.
    InvalidScore = 18,
    /// A badge name is empty or exceeds its maximum length.
    InvalidBadge = 19,
    /// The participant already has this active badge.
    BadgeAlreadyAwarded = 20,
    /// The requested badge does not exist.
    BadgeNotFound = 21,
    /// The requested badge has already been revoked.
    BadgeAlreadyRevoked = 22,
    /// The participant has reached the maximum number of distinct badges.
    BadgeLimitReached = 23,
    /// Challenge actions are disabled while the challenge is paused.
    ChallengePaused = 24,
    /// The requested pause or resume transition is not valid.
    InvalidPauseState = 25,
}

/// How a participant's success is measured. The unit of
/// [`ChallengeConfig::target`] depends on the kind.
#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum ChallengeKind {
    /// Total amount saved, in stroops, must reach `target`.
    TotalSaved,
    /// Number of distinct periods (of `period` seconds, counted from the
    /// challenge start) with at least one deposit must reach `target`.
    Consistency,
    /// Growth of savings over the participant's first deposit, in basis
    /// points, must reach `target`. `10_000` means the participant at least
    /// doubled their opening deposit.
    GrowthRate,
}

/// Lifecycle state of a [`Challenge`].
#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum ChallengeStatus {
    /// Accepting joins and deposits until the deadline. Settlement opens once
    /// the deadline passes.
    Open,
    /// The deadline has passed and the outcome is fixed (winners and prize
    /// pool). Participants are being settled.
    Settling,
    /// Every participant has been settled; no funds remain.
    Closed,
}

/// Parameters for [`crate::ChallengeContract::create_challenge`].
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct ChallengeConfig {
    /// SEP-41 token used for stakes and savings.
    pub token: Address,
    pub kind: ChallengeKind,
    /// Success threshold; its unit depends on `kind`.
    pub target: i128,
    /// Stake, in stroops, each participant pays to join.
    pub entry_fee: i128,
    /// Share of an unsuccessful participant's stake, in basis points
    /// (`0..=10_000`), that goes to the prize pool.
    pub penalty_bps: u32,
    /// Ledger timestamp after which joins and deposits stop and settlement
    /// opens.
    pub deadline: u64,
    /// Period length in seconds for [`ChallengeKind::Consistency`]. Ignored
    /// by the other kinds.
    pub period: u64,
    /// Participants required for prizes to be paid. With fewer, everyone is
    /// refunded in full.
    pub min_participants: u32,
    /// Upper bound on participants (at most [`crate::MAX_PARTICIPANTS`]).
    pub max_participants: u32,
}

/// A savings challenge.
///
/// Stored under [`DataKey::Challenge`] in persistent storage.
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Challenge {
    pub id: u64,
    pub creator: Address,
    pub config: ChallengeConfig,
    pub status: ChallengeStatus,
    /// Ledger timestamp at creation; consistency periods count from here.
    pub start: u64,
    pub participant_count: u32,
    /// Successful participants. Set when the outcome is fixed; zero when the
    /// challenge refunds everyone.
    pub winners: u32,
    /// Sum of the penalties taken from unsuccessful participants. Set when
    /// the outcome is fixed.
    pub prize_pool: i128,
    /// Prize money already paid out to settled winners.
    pub prize_paid: i128,
    pub winners_settled: u32,
    pub settled_count: u32,
}

/// One participant's progress in a challenge.
///
/// Stored under [`DataKey::Participant`] in persistent storage.
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Participant {
    pub address: Address,
    /// Stake paid on joining (the challenge's `entry_fee`).
    pub stake: i128,
    /// Total stroops saved in the challenge.
    pub saved: i128,
    /// Number of deposits made.
    pub deposits: u32,
    /// Amount of the first deposit; the baseline for
    /// [`ChallengeKind::GrowthRate`].
    pub first_deposit: i128,
    /// Distinct periods with at least one deposit (for
    /// [`ChallengeKind::Consistency`]).
    pub active_periods: u32,
    /// Index of the last period with a deposit.
    pub last_period: u64,
    pub joined_at: u64,
    pub settled: bool,
    /// Amount paid out on settlement.
    pub payout: i128,
}

/// A configured split of a challenge's reward pool.
///
/// Stored under [`DataKey::RewardSplit`] in persistent storage once the
/// challenge creator has configured it; mutated in place when it is
/// distributed.
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct RewardSplit {
    /// The challenge whose prize pool this split drains.
    pub challenge_id: u64,
    /// Recipients of the pool, in configuration order. The last recipient
    /// also receives the rounding remainder.
    pub recipients: Vec<Address>,
    /// Share of the pool per recipient, in basis points; parallel to
    /// `recipients` and summing to exactly 10 000.
    pub shares_bps: Vec<u32>,
    /// Ledger timestamp of the latest (re)configuration.
    pub configured_at: u64,
    /// Whether [`crate::ChallengeContract::distribute_rewards`] has already
    /// paid the pool out.
    pub distributed: bool,
    /// Ledger timestamp of the distribution; `0` while undistributed.
    pub distributed_at: u64,
    /// Total stroops paid out by the distribution.
    pub total_paid: i128,
}

/// Entry-fee settings and accounting for one challenge.
///
/// Stored under [`DataKey::EntryFee`] in persistent storage.
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct EntryFeeState {
    pub challenge_id: u64,
    /// Additional fee charged per participant in addition to the refundable stake.
    pub amount: i128,
    /// Fees accrued from joins and not yet transferred to the creator.
    pub accrued: i128,
    /// Fees transferred to the creator over the challenge's lifetime.
    pub total_collected: i128,
    pub configured_at: u64,
}

/// One participant's persisted score and the timestamp of its latest update.
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct LeaderboardEntry {
    pub challenge_id: u64,
    pub participant: Address,
    /// Nonnegative score set by the challenge creator.
    pub score: i128,
    pub updated_at: u64,
}

/// Persistent state for a participant badge.
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct BadgeState {
    pub challenge_id: u64,
    pub participant: Address,
    pub name: String,
    pub awarded_by: Address,
    pub awarded_at: u64,
    pub revoked: bool,
    /// Zero while active; set to the revocation timestamp otherwise.
    pub revoked_at: u64,
}

/// Persistent pause bookkeeping for a challenge.
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct PauseState {
    pub challenge_id: u64,
    pub paused: bool,
    /// Ledger timestamp at which the current pause began; zero while active.
    pub paused_at: u64,
    /// Total seconds spent paused, used to preserve active challenge time.
    pub total_paused: u64,
    pub pause_count: u32,
    /// Ledger timestamp of the most recent resume; zero before the first.
    pub last_resumed_at: u64,
}

/// Storage keys.
#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    /// Monotonic challenge id counter (instance storage).
    NextChallengeId,
    /// [`Challenge`] by id (persistent).
    Challenge(u64),
    /// Addresses that joined a challenge, in join order (persistent).
    Participants(u64),
    /// [`Participant`] by challenge id and address (persistent).
    Participant(u64, Address),
    /// [`RewardSplit`] by challenge id (persistent).
    RewardSplit(u64),
    /// [`EntryFeeState`] by challenge id (persistent).
    EntryFee(u64),
    /// [`LeaderboardEntry`] by challenge id and participant (persistent).
    Score(u64, Address),
    /// [`BadgeState`] by challenge id, participant, and badge name.
    Badge(u64, Address, String),
    /// Distinct badge names by challenge id and participant.
    ParticipantBadges(u64, Address),
    /// [`PauseState`] by challenge id.
    Pause(u64),
}
