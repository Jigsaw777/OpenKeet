use copilot_core::{
    AnswerFailure, AnswerMode, AnswerStatus, CaptureState, Policy, QuestionPhase, Session, Source,
    Span, Speaker, Stability, Utterance,
};

/// Answers every due request with its question text, standing in for a provider.
fn answer_due(session: &mut Session, now_ms: u64) {
    while let Some(work) = session.next_request(now_ms) {
        let answer = format!("Answer: {}", work.request.question);
        session.complete(work.request.key, now_ms, Ok(answer));
    }
}

fn setup(mut policy: Policy) -> Session {
    policy.auto_answer = true;
    let mut session = Session::new(17, Source::REPLAY, policy);
    session.set_capture(CaptureState::Capturing, 0);
    session
}

fn transcript(
    id: u64,
    revision: u64,
    start: u64,
    end: u64,
    stability: Stability,
    text: &str,
) -> Utterance {
    Utterance {
        id,
        revision,
        span: Span {
            start_ms: start,
            end_ms: end,
        },
        stability,
        text: text.to_owned(),
        you: false,
    }
}

fn final_text(session: &mut Session, id: u64, start: u64, end: u64, text: &str) {
    session
        .ingest(transcript(id, 1, start, end, Stability::Final, text))
        .unwrap();
}

#[test]
fn default_policy_detects_without_asking_and_manual_request_keeps_the_same_revision() {
    let mut session = Session::new(1, Source::REPLAY, Policy::default());
    final_text(&mut session, 1, 100, 900, "Explain an inner join.");
    assert!(session.next_request(8_000).is_none());
    let original = session.snapshot().question.unwrap();
    session.request_detected().unwrap();
    let work = session.next_request(8_000).unwrap();
    assert_eq!(work.request.key.question_id, original.id);
    assert_eq!(work.request.key.revision, original.revision);
    assert!(session.request_detected().is_err());
    final_text(
        &mut session,
        2,
        3_000,
        3_900,
        "but select only two columns.",
    );
    assert!(work.is_cancelled());
    assert!(!session.complete(work.request.key, 8_100, Ok("obsolete".into())));
    assert!(session.next_request(8_200).is_none());
    session.request_detected().unwrap();
    answer_due(&mut session, 8_300);
    let history = session.snapshot().history;
    assert_eq!(history.len(), 1);
    assert_eq!(history[0].answer.key.revision, 2);
    assert!(
        history[0]
            .question
            .ends_with("but select only two columns.")
    );
}

#[test]
fn switching_provider_cancels_work_and_requires_a_new_request() {
    let mut session = setup(Policy::default());
    final_text(&mut session, 1, 100, 900, "Explain an inner join.");
    let old = session.next_request(8_000).unwrap();
    session.ask("Why?", 8_050).unwrap();
    session.change_answer_route();
    assert!(old.is_cancelled());
    assert_eq!(session.snapshot().capture, CaptureState::Capturing);
    assert_eq!(session.snapshot().transcript.len(), 1);
    assert!(session.next_request(8_100).is_none());

    session.request_detected().unwrap();
    let retry = session.next_request(8_200).unwrap();
    assert_eq!(retry.request.question, "Why?");
    assert!(session.complete(
        retry.request.key,
        8_300,
        Err(AnswerFailure::AuthenticationRequired)
    ));
    session.request_detected().unwrap();
    assert_eq!(
        session.next_request(8_400).unwrap().request.question,
        "Why?"
    );
}

#[test]
fn repeated_final_is_visible_in_transcript_without_another_answer() {
    let mut session = setup(Policy::default());
    final_text(
        &mut session,
        1,
        100,
        900,
        "How does an API rate limiter work?",
    );
    answer_due(&mut session, 4_200);
    final_text(
        &mut session,
        2,
        4_300,
        5_000,
        "how does an API rate limiter work.",
    );
    answer_due(&mut session, 9_000);
    let snapshot = session.snapshot();
    assert_eq!(snapshot.transcript.len(), 2);
    assert_eq!(snapshot.history.len(), 1);
}

#[test]
fn manual_listening_continues_after_the_unanswered_question_window_fills() {
    let mut session = Session::new(1, Source::REPLAY, Policy::default());
    for n in 1..=40 {
        final_text(
            &mut session,
            n,
            n * 1_000,
            n * 1_000 + 100,
            &format!("Explain case {n}."),
        );
    }
    assert_eq!(session.snapshot().transcript.len(), 40);
    assert!(session.next_request(50_000).is_none());
    session.request_detected().unwrap();
    assert_eq!(
        session.next_request(50_000).unwrap().request.question,
        "Explain case 40."
    );
}

#[test]
fn short_live_question_settles_earlier_but_open_speech_blocks_it() {
    let mut session = Session::new(
        1,
        Source {
            kind: copilot_core::SourceKind::Microphone,
            endpoint_id: Some("mic".into()),
        },
        Policy {
            auto_answer: true,
            ..Policy::default()
        },
    );
    final_text(&mut session, 1, 100, 900, "What is a semaphore?");
    assert!(session.next_request(3_699).is_none());
    session.observe_speech(2, Span::at(3_400)).unwrap();
    assert!(session.next_request(3_700).is_none());
    final_text(
        &mut session,
        2,
        3_400,
        4_100,
        "specifically in a kernel scheduler?",
    );
    assert!(session.next_request(6_899).is_none());
    assert!(session.next_request(7_300).is_some());
}

#[test]
fn late_constraints_consolidate_across_the_supported_short_pause_range() {
    let fixtures = [
        (
            "How would you protect shared state",
            "without blocking the coroutine thread?",
        ),
        (
            "Explain an inner join",
            "but select only certain columns from both tables.",
        ),
        (
            "What is an API latency bottleneck?",
            "specifically in PostgreSQL joins and caching.",
        ),
    ];
    for gap in (500..=3_000).step_by(100) {
        for (head, tail) in fixtures {
            let mut session = setup(Policy::default());
            final_text(&mut session, 1, 100, 800, head);
            session.observe_speech(2, Span::at(800 + gap)).unwrap();
            assert!(
                session.next_request(5_000).is_none(),
                "wait for the delayed final at gap {gap}"
            );
            final_text(&mut session, 2, 800 + gap, 1_200 + gap, tail);
            answer_due(&mut session, 5_000 + gap);
            let snapshot = session.snapshot();
            assert_eq!(snapshot.history.len(), 1);
            assert_eq!(snapshot.history[0].question, format!("{head} {tail}"));
            assert_eq!(snapshot.history[0].answer.key.revision, 2);
        }
    }
}

#[test]
fn a_distinct_question_after_a_short_pause_gets_its_own_answer() {
    let mut session = setup(Policy::default());
    final_text(&mut session, 1, 100, 800, "Why use a mutex?");
    final_text(&mut session, 2, 1_300, 1_800, "Explain an inner join.");
    answer_due(&mut session, 6_000);
    let history = session.snapshot().history;
    assert_eq!(history.len(), 2);
    assert_ne!(
        history[0].answer.key.question_id,
        history[1].answer.key.question_id
    );
    assert!(history[1].follow_up_to.is_none());
}

#[test]
fn scenario_and_acknowledgement_wait_for_the_actual_question() {
    let mut session = setup(Policy::default());
    final_text(
        &mut session,
        1,
        100,
        800,
        "Let's say an API can block for a long time.",
    );
    final_text(&mut session, 2, 1_400, 1_650, "Right, okay.");
    assert_eq!(
        session.snapshot().question.unwrap().phase,
        QuestionPhase::Incomplete
    );
    assert!(session.next_request(4_200).is_none());
    final_text(
        &mut session,
        3,
        5_000,
        5_800,
        "How would you keep the coroutine responsive?",
    );
    let work = session.next_request(9_100).unwrap();
    assert_eq!(work.request.key.revision, 2);
    assert!(work.request.question.contains("an API can block"));
    assert!(
        work.request
            .question
            .ends_with("keep the coroutine responsive?")
    );
    assert!(!work.request.question.contains("Right, okay"));
}

#[test]
fn scenario_and_question_in_one_final_do_not_require_question_punctuation() {
    let mut session = setup(Policy::default());
    let text = "Suppose a request blocks. How would you keep the coroutine responsive";
    final_text(&mut session, 1, 100, 1_400, text);
    let work = session.next_request(4_600).unwrap();
    assert_eq!(work.request.question, text);
}

#[test]
fn follow_up_gets_a_new_id_and_the_prior_checked_answer_after_a_long_pause() {
    let mut session = setup(Policy::default());
    final_text(
        &mut session,
        1,
        100,
        800,
        "How would you protect shared state in a coroutine?",
    );
    let initial = session.next_request(4_000).unwrap();
    assert!(session.complete(
        initial.request.key,
        4_200,
        Ok("Use a suspending mutex.".into())
    ));
    final_text(
        &mut session,
        2,
        36_200,
        37_100,
        "Okay, and what if the API call blocks?",
    );
    let follow = session.next_request(40_300).unwrap();
    let context = follow.request.follow_up.as_ref().unwrap();
    assert_ne!(
        follow.request.key.question_id,
        initial.request.key.question_id
    );
    assert_eq!(context.question_id, initial.request.key.question_id);
    assert_eq!(
        context.checked_answer.as_deref(),
        Some("Use a suspending mutex.")
    );
    let answer = "Keep the API call outside the mutex.".to_owned();
    assert!(session.complete(follow.request.key, 40_400, Ok(answer)));
    let history = session.snapshot().history;
    assert_eq!(history.len(), 2);
    assert_eq!(
        history[1].follow_up_to,
        Some(history[0].answer.key.question_id)
    );
    assert_eq!(history[0].answer.text, "Use a suspending mutex.");
}

#[test]
fn immediate_follow_up_waits_for_its_parent_checked_revision() {
    let mut session = setup(Policy {
        draft_after_ms: Some(350),
        ..Policy::default()
    });
    final_text(&mut session, 1, 100, 800, "Explain an inner join.");
    let draft = session.next_request(1_150).unwrap();
    final_text(
        &mut session,
        2,
        1_300,
        1_850,
        "And what about rows with no match?",
    );
    let parent = session.next_request(1_900).unwrap();
    assert!(draft.is_cancelled());
    assert_eq!(
        parent.request.key.question_id,
        draft.request.key.question_id
    );
    assert!(!session.complete(draft.request.key, 1_950, Ok("Obsolete draft".into())));
    session.complete(parent.request.key, 2_000, Ok("Only matching rows.".into()));
    let follow = session.next_request(5_050).unwrap();
    assert_eq!(
        follow.request.follow_up.unwrap().checked_answer.as_deref(),
        Some("Only matching rows.")
    );
}

#[test]
fn explicit_correction_revises_after_the_normal_continuation_window() {
    let mut session = setup(Policy::default());
    final_text(&mut session, 1, 100, 800, "When should I use a semaphore?");
    answer_due(&mut session, 4_100);
    final_text(
        &mut session,
        2,
        11_000,
        11_900,
        "Actually, I meant a mutex.",
    );
    answer_due(&mut session, 15_200);
    let history = session.snapshot().history;
    assert_eq!(history.len(), 1);
    assert_eq!(history[0].answer.key.revision, 2);
    assert!(history[0].answer.text.to_lowercase().contains("mutex"));
}

#[test]
fn correction_revises_one_checked_entry_and_keeps_the_literal_transcript() {
    let mut session = setup(Policy::default());
    final_text(&mut session, 1, 100, 800, "When should I use a Semaphore?");
    answer_due(&mut session, 4_000);
    final_text(
        &mut session,
        2,
        4_500,
        5_300,
        "Actually, I meant a Mutex, not a Semaphore.",
    );
    let before = session.snapshot();
    assert_eq!(
        before.question.unwrap().answer.unwrap().status,
        AnswerStatus::Superseded
    );
    assert_eq!(before.history[0].answer.key.revision, 1);
    assert_eq!(before.history[0].answer.status, AnswerStatus::Superseded);
    answer_due(&mut session, 9_000);
    let after = session.snapshot();
    assert_eq!(after.history.len(), 1);
    assert_eq!(after.history[0].answer.key.revision, 2);
    assert!(
        after.history[0]
            .answer
            .text
            .to_lowercase()
            .contains("mutex")
    );
    assert!(
        session
            .full_transcript()
            .unwrap()
            .contains("\nActually, I meant a Mutex")
    );
}

#[test]
fn filler_is_transcribed_but_never_queued_for_an_answer() {
    let mut session = setup(Policy::default());
    final_text(
        &mut session,
        1,
        100,
        800,
        "Thanks for joining us this morning.",
    );
    assert!(session.next_request(10_000).is_none());
    assert!(session.snapshot().question.is_none());
    assert_eq!(session.snapshot().transcript.len(), 1);
}

#[test]
fn unfinished_clause_can_continue_after_nearly_five_seconds() {
    let mut session = setup(Policy::default());
    final_text(
        &mut session,
        1,
        100,
        800,
        "Can you explain why cache invalidation is hard when",
    );
    assert_eq!(
        session.snapshot().question.unwrap().phase,
        QuestionPhase::Incomplete
    );
    assert!(session.next_request(5_000).is_none());
    final_text(
        &mut session,
        2,
        5_700,
        6_000,
        "multiple processes share the same keys?",
    );
    answer_due(&mut session, 10_000);
    assert_eq!(session.snapshot().history[0].answer.key.revision, 2);
}

#[test]
fn interim_revisions_and_duplicate_finals_do_not_duplicate_transcript() {
    let mut session = setup(Policy::default());
    let partial = transcript(1, 1, 100, 400, Stability::Interim, "What is a cash");
    session.ingest(partial.clone()).unwrap();
    let sequence = session.snapshot().sequence;
    session.ingest(partial.clone()).unwrap();
    assert_eq!(session.snapshot().sequence, sequence);
    let final_row = transcript(1, 2, 100, 700, Stability::Final, "What is a cache?");
    session.ingest(final_row.clone()).unwrap();
    session.ingest(partial).unwrap();
    session.ingest(final_row).unwrap();
    assert_eq!(session.full_transcript().unwrap(), "What is a cache?");
    // A microphone line is kept and labelled, and never becomes a question.
    let mine = transcript(9, 1, 800, 1_200, Stability::Final, " Should I use Redis? ");
    session.ingest_side(mine);
    let snapshot = session.snapshot();
    assert!(snapshot.transcript[1].you);
    assert_eq!(snapshot.question.unwrap().text, "What is a cache?");
    assert_eq!(
        session.full_transcript().unwrap(),
        "Them: What is a cache?\nYou: Should I use Redis?"
    );
}

#[test]
fn checked_result_waits_for_speech_then_is_rejected_on_revision() {
    let mut session = setup(Policy::default());
    final_text(&mut session, 1, 100, 800, "Explain an inner join.");
    let old = session.next_request(4_000).unwrap();
    session.observe_speech(2, Span::at(4_100)).unwrap();
    assert!(session.complete(old.request.key, 4_300, Ok("Unrevised answer".into())));
    assert!(session.snapshot().history.is_empty());
    final_text(
        &mut session,
        2,
        4_100,
        4_900,
        "but select only certain columns.",
    );
    assert!(old.is_cancelled());
    assert!(!session.append_answer(old.request.key, "late token"));
    assert!(!session.complete(old.request.key, 5_000, Ok("late answer".into())));
    answer_due(&mut session, 8_200);
    assert_eq!(session.snapshot().history[0].answer.key.revision, 2);
}

#[test]
fn superseded_draft_cannot_write_into_checked_request_for_same_revision() {
    let mut session = setup(Policy {
        draft_after_ms: Some(500),
        ..Policy::default()
    });
    final_text(&mut session, 1, 100, 800, "Explain an inner join.");
    let draft = session.next_request(1_300).unwrap();
    assert_eq!(draft.request.key.mode, AnswerMode::Draft);
    assert!(session.append_answer(draft.request.key, "Draft token"));
    let checked = session.next_request(4_000).unwrap();
    assert!(draft.is_cancelled());
    assert_eq!(checked.request.key.mode, AnswerMode::Checked);
    assert!(!session.complete(draft.request.key, 4_001, Ok("stale".into())));
    assert!(session.complete(checked.request.key, 4_002, Ok("verified".into())));
    assert_eq!(session.snapshot().history[0].answer.text, "verified");
}

#[test]
fn timeout_and_cancel_clear_busy_state_and_reject_late_results() {
    let mut session = setup(Policy {
        answer_timeout_ms: 100,
        ..Policy::default()
    });
    session.ask("Explain SQL", 100).unwrap();
    let old = session.next_request(100).unwrap();
    assert!(session.next_request(200).is_none());
    assert!(old.is_cancelled());
    assert_eq!(
        session.snapshot().question.unwrap().phase,
        QuestionPhase::Error
    );
    assert_eq!(
        session.snapshot().notice.as_deref(),
        Some(AnswerFailure::TimedOut.message())
    );
    session.ask("Explain Java", 300).unwrap();
    let new = session.next_request(300).unwrap();
    session.cancel_answer();
    assert!(new.is_cancelled());
    assert!(!session.complete(new.request.key, 320, Ok("late".into())));
    assert_eq!(
        session.snapshot().question.unwrap().phase,
        QuestionPhase::Cancelled
    );
    assert!(session.snapshot().history.is_empty());
}

#[test]
fn gap_cancels_uncertain_audio_work_and_allows_new_questions() {
    let mut session = setup(Policy::default());
    final_text(&mut session, 1, 100, 800, "Explain an inner join.");
    let work = session.next_request(4_000).unwrap();
    session.observe_speech(2, Span::at(4_050)).unwrap();
    session.audio_gap(
        Span {
            start_ms: 4_100,
            end_ms: 4_130,
        },
        30,
        "Device disconnected.",
    );
    assert!(work.is_cancelled());
    assert_eq!(session.snapshot().capture, CaptureState::Recovery);
    assert_eq!(session.snapshot().dropped_ms, 30);
    final_text(&mut session, 2, 4_100, 4_200, "without blocking.");
    session.set_capture(CaptureState::Capturing, 5_000);
    final_text(&mut session, 3, 5_100, 5_700, "Why use a mutex?");
    answer_due(&mut session, 10_000);
    let snapshot = session.snapshot();
    assert_eq!(snapshot.history.len(), 1);
    assert_eq!(snapshot.history[0].question, "Why use a mutex?");
    let events: Vec<_> = session.drain_events().collect();
    assert!(
        events
            .windows(2)
            .all(|pair| pair[0].sequence + 1 == pair[1].sequence)
    );
    assert!(
        events
            .iter()
            .all(|event| event.session_id == snapshot.session_id && event.protocol_version == 1)
    );
}

#[test]
fn a_reported_short_gap_keeps_capture_active() {
    let mut session = setup(Policy::default());
    session.note_audio_gap(
        Span {
            start_ms: 100,
            end_ms: 102,
        },
        2,
        "Short gap.",
    );
    let snapshot = session.snapshot();
    assert_eq!(snapshot.capture, CaptureState::Capturing);
    assert_eq!(snapshot.dropped_ms, 2);
    assert_eq!(snapshot.notice.as_deref(), Some("Short gap."));
}

#[test]
fn full_transcript_and_manual_question_support_legacy_length() {
    let mut session = setup(Policy::default());
    let body = "Practice context. ".repeat(200);
    final_text(&mut session, 1, 100, 800, &body);
    final_text(&mut session, 2, 1_500, 2_400, &body);
    let full = session.full_transcript().unwrap();
    assert!(full.len() > 4_000);
    session.ask(&full, 3_000).unwrap();
    let work = session.next_request(3_000).unwrap();
    assert_eq!(work.request.question, full);
    assert_eq!(work.request.source, Source::TYPED);
}

fn yours(text: &str, start: u64, end: u64) -> Utterance {
    Utterance {
        you: true,
        ..transcript(0, 1, start, end, Stability::Final, text)
    }
}

#[test]
fn your_turn_ends_their_question_in_either_arrival_order() {
    // Your microphone is decoded after the call's speech, so its text can arrive after the
    // interviewer's next line. Its span is reported first and decides the turn either way.
    for span_first in [false, true] {
        let mut session = setup(Policy::default());
        let speak = |session: &mut Session, line: Utterance| {
            if span_first {
                session.observe_turn(line.span);
                Some(line)
            } else {
                session.ingest_side(line);
                None
            }
        };
        final_text(
            &mut session,
            1,
            0,
            3_800,
            "How would you find the first non-repeating character in a string?",
        );
        let late = speak(
            &mut session,
            yours(
                "I'd count characters in a hash map, then scan again for the first count of one.",
                4_000,
                6_200,
            ),
        );
        answer_due(&mut session, 7_100);
        // Within the 5 s continuation window, but after your answer: a linked follow-up.
        final_text(
            &mut session,
            2,
            7_500,
            9_000,
            "And can it be done in one pass?",
        );
        let second = session.snapshot().question.unwrap();
        assert_eq!(
            (second.id, second.revision, second.follow_up_to),
            (2, 1, Some(1))
        );
        assert_eq!(
            session.snapshot().history[0].answer.status,
            AnswerStatus::Checked
        );
        answer_due(&mut session, 12_300);
        let late_too = speak(
            &mut session,
            yours("Can I assume lowercase ASCII only?", 9_500, 11_500),
        );
        // Not a question: no revision, no superseded answer. It stays as context.
        final_text(
            &mut session,
            3,
            12_500,
            13_500,
            "And the input is lowercase ASCII only.",
        );
        for line in [late, late_too].into_iter().flatten() {
            session.ingest_side(line);
        }
        let current = session.snapshot().question.unwrap();
        assert_eq!((current.id, current.revision), (2, 1));
        assert_eq!(current.answer.unwrap().status, AnswerStatus::Checked);
        session.ask("Write the code.", 14_000).unwrap();
        let dialogue = session.next_request(14_000).unwrap().request.dialogue;
        let said: Vec<_> = dialogue
            .iter()
            .map(|t| (t.speaker, t.text.as_str()))
            .collect();
        assert_eq!(
            said[said.len() - 2..],
            [
                (Speaker::You, "Can I assume lowercase ASCII only?"),
                (
                    Speaker::Interviewer,
                    "And the input is lowercase ASCII only."
                )
            ],
            "ordered by when it was said, span_first: {span_first}"
        );
    }
    // A short "okay" is not a turn: the interviewer's next words still continue the question.
    let mut session = setup(Policy::default());
    final_text(
        &mut session,
        1,
        0,
        2_000,
        "How does a hash map handle collisions?",
    );
    session.ingest_side(yours("Okay.", 2_300, 2_900));
    final_text(&mut session, 2, 3_200, 4_500, "And with open addressing.");
    assert_eq!(session.snapshot().question.unwrap().revision, 2);
}

#[test]
fn dialogue_is_ordered_merged_bounded_and_can_be_turned_off() {
    let mut session = Session::new(3, Source::REPLAY, Policy::default());
    session.set_capture(CaptureState::Capturing, 0);
    let mut id = 0;
    let mut said = |session: &mut Session, start: u64, text: &str| {
        id += 1;
        final_text(session, id, start, start + 900, text);
    };
    for n in 0..20 {
        let at = n * 10_000;
        said(
            &mut session,
            at,
            &format!("We deploy on Fridays, week {n}."),
        );
        said(&mut session, at + 1_000, "Staging comes first.");
        session.ingest_side(yours(
            &format!("Understood, week {n}."),
            at + 4_000,
            at + 6_000,
        ));
    }
    session
        .ingest(transcript(
            1_000,
            1,
            300_000,
            301_000,
            Stability::Interim,
            "half a thought",
        ))
        .unwrap();
    session.ask("Summarize the plan.", 310_000).unwrap();
    let work = session.next_request(310_000).unwrap();
    let turns = &work.request.dialogue;
    assert_eq!(turns.len(), copilot_core::MAX_DIALOGUE_TURNS);
    assert_eq!(
        turns[0].text,
        "We deploy on Fridays, week 8. Staging comes first."
    );
    assert_eq!(turns.last().unwrap().text, "Understood, week 19.");
    assert!(
        turns
            .windows(2)
            .all(|t| t[0].speaker != t[1].speaker && t[0].span.start_ms < t[1].span.start_ms)
    );
    assert!(!turns.iter().any(|t| t.text.contains("half a thought")));
    session.complete(work.request.key, 310_000, Ok("Plan.".into()));
    // Long turns: the newest fit, the oldest that fits in part keeps its latest words.
    said(&mut session, 320_000, &"a".repeat(3_500));
    session.ingest_side(yours(&"b".repeat(3_500), 325_000, 330_000));
    session.ask("Summarize again.", 340_000).unwrap();
    let work = session.next_request(340_000).unwrap();
    let turns = &work.request.dialogue;
    assert_eq!(
        turns.iter().map(|t| t.text.len()).sum::<usize>(),
        copilot_core::MAX_DIALOGUE_BYTES
    );
    assert_eq!(turns.len(), 2);
    session.complete(work.request.key, 340_000, Ok("Plan.".into()));
    session.set_dialogue(false);
    session.ask("And now?", 350_000).unwrap();
    let request = session.next_request(350_000).unwrap().request;
    assert!(request.dialogue.is_empty());
    assert!(
        !serde_json::to_string(&request)
            .unwrap()
            .contains("dialogue"),
        "the request is unchanged"
    );
}
